import { decodeFunctionResult, encodeFunctionData, type Address } from "viem";
import { getElysiumChain } from "@/lib/chains";
import { STAKING_ADDRESS, STAKING_CHAIN_ID } from "@/lib/config";
import { stakingAbi, stakingCollectionAbi } from "@/lib/staking/abis";
import { getStakingClient } from "./elysium";

const MULTICALL3_ADDRESS = getElysiumChain(STAKING_CHAIN_ID).multicall3;
const OWNER_OF_BATCH_SIZE = 500;
const COLLECTION_CACHE_MS = 30_000;
const HOLDINGS_CACHE_MS = 20_000;

const multicall3Abi = [
  {
    type: "function",
    name: "aggregate3",
    stateMutability: "payable",
    inputs: [
      {
        name: "calls",
        type: "tuple[]",
        components: [
          { name: "target", type: "address" },
          { name: "allowFailure", type: "bool" },
          { name: "callData", type: "bytes" },
        ],
      },
    ],
    outputs: [
      {
        name: "returnData",
        type: "tuple[]",
        components: [
          { name: "success", type: "bool" },
          { name: "returnData", type: "bytes" },
        ],
      },
    ],
  },
] as const;

type StakingClient = Awaited<ReturnType<typeof getStakingClient>>;

type OwnershipSnapshot = {
  byOwner: Map<string, string[]>;
  blockNumber: number;
  updatedAt: number;
};

type StakingHoldings = {
  nftAddress: Address;
  tokenIds: string[];
  blockNumber: number;
};

let cachedOwnershipSnapshot:
  | { key: string; value: OwnershipSnapshot }
  | undefined;
let ownershipSnapshotInFlight:
  | { key: string; promise: Promise<OwnershipSnapshot> }
  | undefined;

const holdingsCache = new Map<
  string,
  { expiresAt: number; value: StakingHoldings }
>();
const holdingsInFlight = new Map<string, Promise<StakingHoldings>>();

async function readOwnerRange(
  client: StakingClient,
  collectionAddress: Address,
  from: number,
  to: number,
) {
  const calls = [];
  for (let tokenId = from; tokenId <= to; tokenId += 1) {
    calls.push({
      target: collectionAddress,
      allowFailure: true,
      callData: encodeFunctionData({
        abi: stakingCollectionAbi,
        functionName: "ownerOf",
        args: [BigInt(tokenId)],
      }),
    });
  }

  const data = encodeFunctionData({
    abi: multicall3Abi,
    functionName: "aggregate3",
    args: [calls],
  });
  const result = await client.call({ to: MULTICALL3_ADDRESS, data });
  if (!result.data) throw new Error("Multicall3 returned no data");

  return decodeFunctionResult({
    abi: multicall3Abi,
    functionName: "aggregate3",
    data: result.data,
  });
}

async function readOwnershipSnapshot(
  client: StakingClient,
  collectionAddress: Address,
  totalSupply: number,
  blockNumber: number,
): Promise<OwnershipSnapshot> {
  const byOwner = new Map<string, string[]>();
  let failureCount = 0;
  const ranges: { from: number; to: number }[] = [];

  for (let from = 1; from <= totalSupply; from += OWNER_OF_BATCH_SIZE) {
    ranges.push({
      from,
      to: Math.min(from + OWNER_OF_BATCH_SIZE - 1, totalSupply),
    });
  }

  const rangeResults = await Promise.all(
    ranges.map(({ from, to }) =>
      readOwnerRange(client, collectionAddress, from, to),
    ),
  );

  rangeResults.forEach((results, rangeIndex) => {
    const { from } = ranges[rangeIndex];
    results.forEach((result, resultIndex) => {
      if (!result.success) {
        failureCount += 1;
        return;
      }

      const owner = decodeFunctionResult({
        abi: stakingCollectionAbi,
        functionName: "ownerOf",
        data: result.returnData,
      }).toLowerCase();
      const tokenId = String(from + resultIndex);
      const ownerTokens = byOwner.get(owner);
      if (ownerTokens) ownerTokens.push(tokenId);
      else byOwner.set(owner, [tokenId]);
    });
  });

  if (failureCount > Math.floor(0.02 * totalSupply)) {
    throw new Error(
      `ownerOf failed for ${failureCount} of ${totalSupply} tokens`,
    );
  }

  return { byOwner, blockNumber, updatedAt: Date.now() };
}

async function getOwnershipSnapshot(
  client: StakingClient,
  collectionAddress: Address,
  fresh: boolean,
): Promise<OwnershipSnapshot> {
  const key = collectionAddress.toLowerCase();
  if (
    !fresh &&
    cachedOwnershipSnapshot?.key === key &&
    cachedOwnershipSnapshot.value.updatedAt + COLLECTION_CACHE_MS > Date.now()
  ) {
    return cachedOwnershipSnapshot.value;
  }

  const inFlight = ownershipSnapshotInFlight;
  if (!fresh && inFlight?.key === key) return inFlight.promise;

  const promise: Promise<OwnershipSnapshot> = (async () => {
    const [totalSupply, blockNumber] = await Promise.all([
      client.readContract({
        address: collectionAddress,
        abi: stakingCollectionAbi,
        functionName: "totalSupply",
      }),
      client.getBlockNumber(),
    ]);

    return readOwnershipSnapshot(
      client,
      collectionAddress,
      Number(totalSupply),
      Number(blockNumber),
    );
  })().finally(() => {
    if (ownershipSnapshotInFlight?.promise === promise) {
      ownershipSnapshotInFlight = undefined;
    }
  });

  ownershipSnapshotInFlight = { key, promise };
  return promise;
}

export async function getStakingHoldings(
  address: Address,
  options: { fresh?: boolean } = {},
): Promise<StakingHoldings> {
  const client = await getStakingClient();
  const nftAddress = await client.readContract({
    address: STAKING_ADDRESS,
    abi: stakingAbi,
    functionName: "nft",
  });
  const key = `${nftAddress.toLowerCase()}|${address.toLowerCase()}`;

  if (!options.fresh) {
    const cached = holdingsCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const inFlight = holdingsInFlight.get(key);
    if (inFlight) return inFlight;
  }

  const promise: Promise<StakingHoldings> = (async () => {
    const snapshot = await getOwnershipSnapshot(
      client,
      nftAddress,
      options.fresh === true,
    );
    const holdings = {
      nftAddress,
      tokenIds: snapshot.byOwner.get(address.toLowerCase()) ?? [],
      blockNumber: snapshot.blockNumber,
    };

    holdingsCache.set(key, {
      expiresAt: Date.now() + HOLDINGS_CACHE_MS,
      value: holdings,
    });
    return holdings;
  })().finally(() => {
    if (holdingsInFlight.get(key) === promise) holdingsInFlight.delete(key);
  });

  holdingsInFlight.set(key, promise);
  return promise;
}

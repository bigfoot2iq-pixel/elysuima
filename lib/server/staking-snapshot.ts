import type { Address } from "viem";
import { STAKING_ADDRESS } from "@/lib/config";
import { stakingAbi, stakingCollectionAbi } from "@/lib/staking/abis";
import type { SnapshotWallet, StakingSnapshot } from "@/lib/staking/snapshot";
import { getStakingClient } from "./elysium";

/** Calldata bytes per multicall: about 500 single-argument reads. */
const MULTICALL_BATCH_BYTES = 18_000;

/**
 * Reads the owner of every NFT, and the stake record of every NFT in escrow,
 * at one block. The result is checked against the contracts' own counters and
 * the call throws on any mismatch, so a partial read never looks complete.
 */
export async function readStakingSnapshot(): Promise<StakingSnapshot> {
  const client = await getStakingClient();
  const [block, nftAddress] = await Promise.all([
    client.getBlock({ blockTag: "latest" }),
    client.readContract({
      address: STAKING_ADDRESS,
      abi: stakingAbi,
      functionName: "nft",
    }),
  ]);
  if (block.number === null) throw new Error("The latest block has no number");
  const blockNumber = block.number;

  const [tiers, totalStaked, totalSupply, maxSupply] = await client.multicall({
    contracts: [
      { address: STAKING_ADDRESS, abi: stakingAbi, functionName: "getTiers" },
      { address: STAKING_ADDRESS, abi: stakingAbi, functionName: "totalStaked" },
      {
        address: nftAddress,
        abi: stakingCollectionAbi,
        functionName: "totalSupply",
      },
      {
        address: nftAddress,
        abi: stakingCollectionAbi,
        functionName: "maxSupply",
      },
    ],
    allowFailure: false,
    blockNumber,
  });

  // Unminted and burned ids revert, so individual failures are expected here.
  // The total supply check below catches any that were real read errors.
  const owners = await client.multicall({
    contracts: Array.from({ length: Number(maxSupply) }, (_, index) => ({
      address: nftAddress,
      abi: stakingCollectionAbi,
      functionName: "ownerOf" as const,
      args: [BigInt(index + 1)] as const,
    })),
    allowFailure: true,
    batchSize: MULTICALL_BATCH_BYTES,
    blockNumber,
  });

  const wallets = new Map<Address, SnapshotWallet>();
  const walletFor = (address: Address) => {
    let wallet = wallets.get(address);
    if (!wallet) {
      wallet = {
        address,
        stakedByPeriod: tiers.map(() => 0),
        staked: 0,
        held: 0,
        total: 0,
      };
      wallets.set(address, wallet);
    }
    return wallet;
  };

  const escrow = STAKING_ADDRESS.toLowerCase();
  const escrowedIds: bigint[] = [];
  let found = 0;
  let held = 0;

  owners.forEach((result, index) => {
    if (result.status !== "success") return;
    found += 1;
    if (result.result.toLowerCase() === escrow) {
      escrowedIds.push(BigInt(index + 1));
      return;
    }
    const wallet = walletFor(result.result);
    wallet.held += 1;
    wallet.total += 1;
    held += 1;
  });

  if (found !== Number(totalSupply)) {
    throw new Error(`Read ${found} NFT owners, expected ${totalSupply}`);
  }

  const stakes = await client.multicall({
    contracts: escrowedIds.map((tokenId) => ({
      address: STAKING_ADDRESS,
      abi: stakingAbi,
      functionName: "stakes" as const,
      args: [tokenId] as const,
    })),
    allowFailure: false,
    batchSize: MULTICALL_BATCH_BYTES,
    blockNumber,
  });

  const stakedByTier = tiers.map(() => 0);
  let staked = 0;
  for (const [staker, , tierId] of stakes) {
    if (BigInt(staker) === 0n) continue;
    const wallet = walletFor(staker);
    wallet.stakedByPeriod[tierId] += 1;
    wallet.staked += 1;
    wallet.total += 1;
    stakedByTier[tierId] += 1;
    staked += 1;
  }

  if (staked !== Number(totalStaked)) {
    throw new Error(`Read ${staked} stakes, expected ${totalStaked}`);
  }

  // A period that is switched off only matters while NFTs are still in it.
  const periods = tiers
    .map((tier, tierId) => ({
      tierId,
      duration: tier.duration,
      active: tier.active,
      staked: stakedByTier[tierId],
    }))
    .filter((period) => period.active || period.staked > 0)
    .sort((a, b) => a.duration - b.duration || a.tierId - b.tierId);

  return {
    blockNumber: Number(blockNumber),
    takenAt: Number(block.timestamp),
    periods,
    wallets: [...wallets.values()]
      .map((wallet) => ({
        ...wallet,
        stakedByPeriod: periods.map(
          (period) => wallet.stakedByPeriod[period.tierId],
        ),
      }))
      .sort(
        (a, b) =>
          b.total - a.total ||
          b.staked - a.staked ||
          a.address.localeCompare(b.address),
      ),
    totals: { staked, held, total: staked + held },
    unassigned: escrowedIds.length - staked,
  };
}

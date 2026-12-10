"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { zeroAddress, type Address } from "viem";
import {
  useAccount,
  useBlock,
  useReadContract,
  useReadContracts,
} from "wagmi";
import { useNow } from "@/hooks/use-now";
import {
  IS_STAKING_CONFIGURED,
  STAKING_ADDRESS,
  STAKING_CHAIN_ID,
  TOKENOMICS,
} from "@/lib/config";
import {
  stakingAbi,
  stakingCollectionAbi,
  transferValidatorAbi,
} from "@/lib/staking/abis";
import type { Stake, StakingHoldings } from "@/lib/staking/model";

const HOLDINGS_QUERY_KEY = "staking-holdings";
const STAKED_TOKENS_PAGE_SIZE = 200n;

async function fetchHoldings(
  address: Address | undefined,
  fresh: boolean,
): Promise<StakingHoldings> {
  const response = await fetch("/api/staking/holdings", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address, fresh }),
    cache: "no-store",
  });
  const payload = (await response.json()) as StakingHoldings;
  if (!response.ok) {
    throw new Error(payload.message ?? "Your NFTs could not be read.");
  }
  return payload;
}

function useStakingChainNow() {
  const localNow = useNow(1_000);
  const { data: block, dataUpdatedAt } = useBlock({
    chainId: STAKING_CHAIN_ID,
    query: {
      enabled: IS_STAKING_CONFIGURED,
      refetchInterval: 30_000,
    },
  });

  return localNow
    ? localNow +
        (block ? Number(block.timestamp) - Math.floor(dataUpdatedAt / 1_000) : 0)
    : 0;
}

export function useStakingData() {
  const { address, chainId } = useAccount();
  const queryClient = useQueryClient();
  const now = useStakingChainNow();

  const globals = useReadContracts({
    contracts: [
      {
        address: STAKING_ADDRESS,
        abi: stakingAbi,
        functionName: "getTiers",
        chainId: STAKING_CHAIN_ID,
      },
      {
        address: STAKING_ADDRESS,
        abi: stakingAbi,
        functionName: "paused",
        chainId: STAKING_CHAIN_ID,
      },
      {
        address: STAKING_ADDRESS,
        abi: stakingAbi,
        functionName: "emergencyExit",
        chainId: STAKING_CHAIN_ID,
      },
      {
        address: STAKING_ADDRESS,
        abi: stakingAbi,
        functionName: "totalStaked",
        chainId: STAKING_CHAIN_ID,
      },
      {
        address: STAKING_ADDRESS,
        abi: stakingAbi,
        functionName: "MAX_BATCH",
        chainId: STAKING_CHAIN_ID,
      },
      {
        address: STAKING_ADDRESS,
        abi: stakingAbi,
        functionName: "nft",
        chainId: STAKING_CHAIN_ID,
      },
    ],
    allowFailure: true,
    query: {
      enabled: IS_STAKING_CONFIGURED,
      refetchInterval: 20_000,
      refetchOnWindowFocus: true,
    },
  });
  const [
    tiersResult,
    pausedResult,
    emergencyExitResult,
    totalStakedResult,
    maxBatchResult,
    nftResult,
  ] = globals.data ?? [];

  const tiers = useMemo(
    () =>
      tiersResult?.status === "success"
        ? (
            tiersResult.result as readonly {
              duration: number;
              active: boolean;
            }[]
          ).map((tier, id) => ({
            id,
            duration: Number(tier.duration),
            active: tier.active,
          }))
        : [],
    [tiersResult],
  );
  const nftAddress =
    nftResult?.status === "success"
      ? (nftResult.result as Address)
      : undefined;

  const validatorQuery = useReadContract({
    address: nftAddress,
    abi: stakingCollectionAbi,
    functionName: "getTransferValidator",
    chainId: STAKING_CHAIN_ID,
    query: {
      enabled: Boolean(nftAddress),
      refetchInterval: 20_000,
      retry: 1,
    },
  });
  const transferValidator =
    validatorQuery.data && validatorQuery.data !== zeroAddress
      ? validatorQuery.data
      : undefined;

  const whitelistQuery = useReadContract({
    address: transferValidator,
    abi: transferValidatorAbi,
    functionName: "isAccountWhitelistedByCollection",
    args:
      nftAddress && transferValidator
        ? [nftAddress, STAKING_ADDRESS]
        : undefined,
    chainId: STAKING_CHAIN_ID,
    query: {
      enabled: Boolean(nftAddress && transferValidator),
      refetchInterval: 20_000,
      retry: 1,
    },
  });
  const securityPolicyQuery = useReadContract({
    address: transferValidator,
    abi: transferValidatorAbi,
    functionName: "getCollectionSecurityPolicy",
    args: nftAddress ? [nftAddress] : undefined,
    chainId: STAKING_CHAIN_ID,
    query: {
      enabled: Boolean(nftAddress && transferValidator),
      refetchInterval: 20_000,
      retry: 1,
    },
  });
  const securityLevel = securityPolicyQuery.data?.[0];
  const transferBlocked = Boolean(
    nftAddress &&
      transferValidator &&
      (securityLevel === undefined || securityLevel >= 3) &&
      whitelistQuery.data === false,
  );

  const maxBatch =
    maxBatchResult?.status === "success" ? Number(maxBatchResult.result) : 50;
  const totalStaked =
    totalStakedResult?.status === "success"
      ? (totalStakedResult.result as bigint)
      : undefined;

  const supply = useReadContracts({
    contracts: nftAddress
      ? [
          {
            address: nftAddress,
            abi: stakingCollectionAbi,
            functionName: "totalSupply",
            chainId: STAKING_CHAIN_ID,
          },
          {
            address: nftAddress,
            abi: stakingCollectionAbi,
            functionName: "maxSupply",
            chainId: STAKING_CHAIN_ID,
          },
        ]
      : [],
    allowFailure: true,
    query: {
      enabled: IS_STAKING_CONFIGURED && Boolean(nftAddress),
      staleTime: 300_000,
      refetchOnWindowFocus: true,
      retry: 2,
    },
  });
  const [totalSupplyResult, maxSupplyResult] = supply.data ?? [];
  const totalSupply =
    totalSupplyResult?.status === "success"
      ? (totalSupplyResult.result as bigint)
      : undefined;
  const maxSupply =
    maxSupplyResult?.status === "success"
      ? (maxSupplyResult.result as bigint)
      : undefined;
  const nftSupply =
    totalSupply && totalSupply > 0n
      ? totalSupply
      : maxSupply && maxSupply > 0n
        ? maxSupply
        : supply.isSuccess || supply.isError || globals.isSuccess || globals.isError
          ? TOKENOMICS.nftSupply
          : undefined;

  const walletEnabled = IS_STAKING_CONFIGURED && Boolean(address);
  const stakedCountQuery = useReadContract({
    address: STAKING_ADDRESS,
    abi: stakingAbi,
    functionName: "stakedCount",
    args: address ? [address] : undefined,
    chainId: STAKING_CHAIN_ID,
    query: { enabled: walletEnabled, refetchInterval: 20_000 },
  });
  const pageCount = Math.ceil(
    (stakedCountQuery.data !== undefined ? Number(stakedCountQuery.data) : 0) /
      Number(STAKED_TOKENS_PAGE_SIZE),
  );

  const stakedTokenPages = useReadContracts({
    contracts: address
      ? Array.from({ length: pageCount }, (_, index) => ({
          address: STAKING_ADDRESS,
          abi: stakingAbi,
          functionName: "stakedTokensOf",
          args: [
            address,
            STAKED_TOKENS_PAGE_SIZE * BigInt(index),
            STAKED_TOKENS_PAGE_SIZE,
          ],
          chainId: STAKING_CHAIN_ID,
        }))
      : [],
    allowFailure: true,
    query: {
      enabled: walletEnabled && pageCount > 0,
      refetchInterval: 20_000,
    },
  });
  const stakedTokenIds = useMemo(() => {
    const ids: bigint[] = [];
    for (const result of stakedTokenPages.data ?? []) {
      if (result.status === "success") {
        ids.push(...(result.result as unknown as readonly bigint[]));
      }
    }
    return ids.sort((a, b) => (a < b ? -1 : Number(a > b)));
  }, [stakedTokenPages.data]);

  const stakeDetails = useReadContracts({
    contracts: stakedTokenIds.map((tokenId) => ({
      address: STAKING_ADDRESS,
      abi: stakingAbi,
      functionName: "stakes",
      args: [tokenId],
      chainId: STAKING_CHAIN_ID,
    })),
    allowFailure: true,
    query: {
      enabled: walletEnabled && stakedTokenIds.length > 0,
      refetchInterval: 20_000,
    },
  });
  const stakes = useMemo(() => {
    const result: Stake[] = [];
    (stakeDetails.data ?? []).forEach((detail, index) => {
      if (detail.status !== "success") return;
      const [owner, unlockAt, tierId] = detail.result as unknown as readonly [
        Address,
        number,
        number,
      ];
      if (address && owner.toLowerCase() === address.toLowerCase()) {
        result.push({
          tokenId: stakedTokenIds[index],
          unlockAt: Number(unlockAt),
          tierId: Number(tierId),
        });
      }
    });
    return result;
  }, [stakeDetails.data, stakedTokenIds, address]);

  const approvalQuery = useReadContract({
    address: nftAddress,
    abi: stakingCollectionAbi,
    functionName: "isApprovedForAll",
    args: address ? [address, STAKING_ADDRESS] : undefined,
    chainId: STAKING_CHAIN_ID,
    query: {
      enabled: walletEnabled && Boolean(nftAddress),
      refetchInterval: 20_000,
    },
  });

  const holdingsQuery = useQuery<StakingHoldings>({
    queryKey: [HOLDINGS_QUERY_KEY, address?.toLowerCase()],
    enabled: walletEnabled,
    queryFn: () => fetchHoldings(address, false),
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: 1,
  });
  const stakedIdSet = useMemo(
    () => new Set(stakedTokenIds.map((tokenId) => tokenId.toString())),
    [stakedTokenIds],
  );
  const available = useMemo(
    () =>
      (holdingsQuery.data?.tokenIds ?? [])
        .filter((tokenId) => !stakedIdSet.has(tokenId))
        .map((tokenId) => BigInt(tokenId)),
    [holdingsQuery.data, stakedIdSet],
  );

  const { refetch: refetchGlobals } = globals;
  const { refetch: refetchStakedCount } = stakedCountQuery;
  const { refetch: refetchTokenIds } = stakedTokenPages;
  const { refetch: refetchStakeDetails } = stakeDetails;
  const { refetch: refetchApproval } = approvalQuery;
  const refresh = useCallback(async () => {
    if (address) {
      await queryClient.fetchQuery({
        queryKey: [HOLDINGS_QUERY_KEY, address.toLowerCase()],
        queryFn: () => fetchHoldings(address, true),
        staleTime: 0,
      });
    }
    await Promise.all([
      refetchGlobals(),
      refetchStakedCount(),
      refetchTokenIds(),
      refetchStakeDetails(),
      refetchApproval(),
    ]);
  }, [
    address,
    queryClient,
    refetchGlobals,
    refetchStakedCount,
    refetchTokenIds,
    refetchStakeDetails,
    refetchApproval,
  ]);

  return {
    configured: IS_STAKING_CONFIGURED,
    address,
    chainId,
    now,
    tiers,
    paused: pausedResult?.status === "success" && Boolean(pausedResult.result),
    emergencyExit:
      emergencyExitResult?.status === "success" &&
      Boolean(emergencyExitResult.result),
    totalStaked,
    nftSupply,
    maxBatch,
    nftAddress,
    transferValidator,
    transferBlocked,
    stakes,
    available,
    approved: approvalQuery.data === true,
    approvalKnown: approvalQuery.data !== undefined,
    loadingGlobals: globals.isLoading,
    loadingWallet:
      walletEnabled &&
      (stakedCountQuery.isLoading ||
        holdingsQuery.isLoading ||
        stakedTokenPages.isLoading ||
        stakeDetails.isLoading),
    holdingsError: holdingsQuery.isError ? holdingsQuery.error.message : null,
    globalsError:
      globals.isError ||
      (globals.data !== undefined && tiersResult?.status === "failure"),
    statsError: Boolean(
      globals.isError || totalStakedResult?.status === "failure",
    ),
    refetchHoldings: holdingsQuery.refetch,
    refresh,
  };
}

export type StakingData = ReturnType<typeof useStakingData>;

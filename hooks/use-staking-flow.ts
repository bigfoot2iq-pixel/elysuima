"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Address, Hash } from "viem";
import {
  useAccount,
  usePublicClient,
  useSwitchChain,
  useWriteContract,
} from "wagmi";
import {
  IS_STAKING_CONFIGURED,
  STAKING_ADDRESS,
  STAKING_CHAIN_ID,
} from "@/lib/config";
import { stakingAbi, stakingCollectionAbi } from "@/lib/staking/abis";
import {
  hasContractRevert,
  stakingErrorMessage,
} from "@/lib/staking/errors";
import type {
  StakingTier,
  StakingTransactionAction,
} from "@/lib/staking/model";

const ACTION_MESSAGES = {
  approve: {
    submitted: "Approval submitted",
    done: "Collection approved",
    detail: "Confirm the stake in your wallet to finish.",
    failed: "Approval failed",
  },
  revoke: {
    submitted: "Revoke submitted",
    done: "Approval revoked",
    detail: "The staking contract can no longer move your NFTs.",
    failed: "Revoke failed",
  },
  stake: {
    submitted: "Stake submitted",
    done: "NFTs staked",
    detail: "They are locked until the timer ends.",
    failed: "Stake failed",
  },
  unstake: {
    submitted: "Unstake submitted",
    done: "NFTs unstaked",
    detail: "Your NFTs are back in your wallet.",
    failed: "Unstake failed",
  },
} as const;

export type StakingPhase =
  | "idle"
  | "switching"
  | "confirming"
  | "pending"
  | "success"
  | "error";

type StakingFlowOptions = {
  nftAddress: Address | undefined;
  approved: boolean;
  onSettled?: () => void | Promise<void>;
  onConfirmed?: (action: StakingTransactionAction) => void;
};

export function useStakingFlow(options: StakingFlowOptions) {
  const { address, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: STAKING_CHAIN_ID });

  const [phase, setPhase] = useState<StakingPhase>("idle");
  const [action, setAction] = useState<StakingTransactionAction | null>(null);
  const [hash, setHash] = useState<Hash | undefined>();
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const operation = useRef(0);
  const onSettledRef = useRef(options.onSettled);
  const onConfirmedRef = useRef(options.onConfirmed);
  const approvedRef = useRef(options.approved);
  const nftAddressRef = useRef(options.nftAddress);

  useEffect(() => {
    onSettledRef.current = options.onSettled;
    onConfirmedRef.current = options.onConfirmed;
    approvedRef.current = options.approved;
    nftAddressRef.current = options.nftAddress;
  }, [
    options.onSettled,
    options.onConfirmed,
    options.approved,
    options.nftAddress,
  ]);

  const reset = useCallback(() => {
    operation.current += 1;
    setPhase("idle");
    setAction(null);
    setHash(undefined);
    setError(null);
  }, []);

  const notifySettled = useCallback(() => {
    Promise.resolve(onSettledRef.current?.()).catch(() => {});
  }, []);

  const failSimulation = useCallback(
    (failedAction: StakingTransactionAction, cause: unknown) => {
      const message = stakingErrorMessage(cause);
      setAction(failedAction);
      setHash(undefined);
      setPhase("error");
      setError(message);
      toast.error(ACTION_MESSAGES[failedAction].failed, {
        description: message,
      });
    },
    [],
  );

  const ensureChain = useCallback(async () => {
    if (chainId === STAKING_CHAIN_ID) return true;
    setError(null);
    setPhase("switching");
    try {
      await switchChainAsync({ chainId: STAKING_CHAIN_ID });
      return true;
    } catch (cause) {
      const message = stakingErrorMessage(cause);
      setPhase("error");
      setError(message);
      toast.error("Could not switch network", { description: message });
      return false;
    }
  }, [chainId, switchChainAsync]);

  const runTransaction = useCallback(
    async (
      transactionAction: StakingTransactionAction,
      submit: () => Promise<Hash>,
      options?: { continues?: boolean },
    ) => {
      let currentHash: Hash | undefined;
      if (!publicClient) {
        const message = "The network is not ready. Refresh and try again.";
        setPhase("error");
        setError(message);
        toast.error(ACTION_MESSAGES[transactionAction].failed, {
          description: message,
        });
        return false;
      }

      const operationId = ++operation.current;
      setError(null);
      setHash(undefined);
      setAction(transactionAction);
      setPhase("confirming");
      let replaced = false;

      try {
        const submittedHash = await submit();
        currentHash = submittedHash;
        setHash(submittedHash);
        setPhase("pending");
        toast.loading(ACTION_MESSAGES[transactionAction].submitted, {
          id: submittedHash,
          description: "Waiting for Elysium to confirm…",
        });

        const receipt = await publicClient.waitForTransactionReceipt({
          hash: submittedHash,
          timeout: 90_000,
          onReplaced: (replacement) => {
            if (replacement.reason !== "repriced") {
              replaced = true;
              return;
            }
            if (currentHash) toast.dismiss(currentHash);
            currentHash = replacement.transaction.hash;
            setHash(currentHash);
            toast.loading(ACTION_MESSAGES[transactionAction].submitted, {
              id: currentHash,
              description: "Waiting for Elysium to confirm…",
            });
          },
        });

        if (replaced) {
          const message =
            "The transaction was cancelled or replaced in your wallet.";
          setPhase("error");
          setError(message);
          toast.error(ACTION_MESSAGES[transactionAction].failed, {
            id: currentHash,
            description: message,
          });
          return false;
        }

        if (receipt.status === "reverted") {
          const message =
            "The transaction was reverted on-chain. Nothing changed.";
          setPhase("error");
          setError(message);
          toast.error(ACTION_MESSAGES[transactionAction].failed, {
            id: currentHash,
            description: message,
          });
          return false;
        }

        if (!options?.continues) setPhase("success");
        toast.success(ACTION_MESSAGES[transactionAction].done, {
          id: currentHash,
          description: ACTION_MESSAGES[transactionAction].detail,
        });
        onConfirmedRef.current?.(transactionAction);
        notifySettled();
        window.setTimeout(notifySettled, 3_000);
        if (!options?.continues) {
          window.setTimeout(() => {
            if (operation.current === operationId) reset();
          }, 6_000);
        }
        return true;
      } catch (cause) {
        const message = stakingErrorMessage(cause);
        setPhase("error");
        setError(message);
        toast.error(ACTION_MESSAGES[transactionAction].failed, {
          id: currentHash,
          description: message,
        });
        return false;
      }
    },
    [publicClient, reset, notifySettled],
  );

  const revoke = useCallback(async () => {
    const nftAddress = nftAddressRef.current;
    if (!nftAddress || !address || inFlight.current) return;
    inFlight.current = true;
    setError(null);
    try {
      if (!(await ensureChain())) return;
      await runTransaction("revoke", () =>
        writeContractAsync({
          address: nftAddress,
          abi: stakingCollectionAbi,
          functionName: "setApprovalForAll",
          args: [STAKING_ADDRESS, false],
          chainId: STAKING_CHAIN_ID,
        }),
      );
    } finally {
      inFlight.current = false;
    }
  }, [address, ensureChain, runTransaction, writeContractAsync]);

  const stake = useCallback(
    async (tokenIds: bigint[], tier: StakingTier) => {
      const nftAddress = nftAddressRef.current;
      if (
        !IS_STAKING_CONFIGURED ||
        !address ||
        !nftAddress ||
        tokenIds.length === 0 ||
        inFlight.current
      ) {
        return;
      }

      inFlight.current = true;
      setError(null);
      try {
        if (!(await ensureChain())) return;

        let approved = approvedRef.current === true;
        if (publicClient) {
          try {
            approved = await publicClient.readContract({
              address: nftAddress,
              abi: stakingCollectionAbi,
              functionName: "isApprovedForAll",
              args: [address, STAKING_ADDRESS],
            });
          } catch {}
        }
        const approvedBeforeFlow = approved;

        if (
          !approved &&
          !(await runTransaction(
            "approve",
            () =>
              writeContractAsync({
                address: nftAddress,
                abi: stakingCollectionAbi,
                functionName: "setApprovalForAll",
                args: [STAKING_ADDRESS, true],
                chainId: STAKING_CHAIN_ID,
              }),
            { continues: true },
          ))
        ) {
          return;
        }

        if (publicClient && approvedBeforeFlow) {
          try {
            await publicClient.simulateContract({
              account: address,
              address: STAKING_ADDRESS,
              abi: stakingAbi,
              functionName: "stake",
              args: [tokenIds, BigInt(tier.id), BigInt(tier.duration)],
            });
          } catch (cause) {
            if (hasContractRevert(cause)) {
              failSimulation("stake", cause);
              return;
            }
          }
        }

        await runTransaction("stake", () =>
          writeContractAsync({
            address: STAKING_ADDRESS,
            abi: stakingAbi,
            functionName: "stake",
            args: [tokenIds, BigInt(tier.id), BigInt(tier.duration)],
            chainId: STAKING_CHAIN_ID,
          }),
        );
      } finally {
        inFlight.current = false;
      }
    },
    [
      address,
      ensureChain,
      publicClient,
      failSimulation,
      runTransaction,
      writeContractAsync,
    ],
  );

  const unstake = useCallback(
    async (tokenIds: bigint[]) => {
      if (
        !IS_STAKING_CONFIGURED ||
        !address ||
        tokenIds.length === 0 ||
        inFlight.current
      ) {
        return;
      }

      inFlight.current = true;
      setError(null);
      try {
        if (!(await ensureChain())) return;
        if (publicClient) {
          try {
            await publicClient.simulateContract({
              account: address,
              address: STAKING_ADDRESS,
              abi: stakingAbi,
              functionName: "unstake",
              args: [tokenIds],
            });
          } catch (cause) {
            if (hasContractRevert(cause)) {
              failSimulation("unstake", cause);
              return;
            }
          }
        }
        await runTransaction("unstake", () =>
          writeContractAsync({
            address: STAKING_ADDRESS,
            abi: stakingAbi,
            functionName: "unstake",
            args: [tokenIds],
            chainId: STAKING_CHAIN_ID,
          }),
        );
      } finally {
        inFlight.current = false;
      }
    },
    [
      address,
      ensureChain,
      publicClient,
      failSimulation,
      runTransaction,
      writeContractAsync,
    ],
  );

  return {
    phase,
    action,
    hash,
    error,
    busy: phase === "switching" || phase === "confirming" || phase === "pending",
    revoke,
    stake,
    unstake,
    reset,
  };
}

export type StakingFlow = ReturnType<typeof useStakingFlow>;

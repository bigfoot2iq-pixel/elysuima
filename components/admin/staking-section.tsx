"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Coins,
  Loader2,
  Pause,
  Play,
  ShieldAlert,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import type { Address, Hash } from "viem";
import {
  useAccount,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import {
  explorerAddressFor,
  explorerTxFor,
  getElysiumChain,
} from "@/lib/chains";
import {
  IS_STAKING_CONFIGURED,
  STAKING_ADDRESS,
  STAKING_CHAIN_ID,
} from "@/lib/config";
import { shortAddress } from "@/lib/format";
import { stakingAbi } from "@/lib/staking/abis";
import {
  useStakingData,
  type StakingTier,
} from "./admin-data";
import {
  CardHeading,
  ConnectPrompt,
  KeyValueRow,
  MiniStat,
  Notice,
  Panel,
  SectionHeader,
  StatusPill,
  Switch,
  TxBar,
  type Tone,
} from "./admin-ui";
import { sameAddress, txError } from "./admin-utils";
import { ReturnStakedNftForm } from "./return-staked-nft-form";
import {
  formatStakingDuration,
  StakingPeriodsPanel,
} from "./staking-periods";

const stakingChain = getElysiumChain(STAKING_CHAIN_ID);

function formatInteger(value: bigint | undefined) {
  return value === undefined
    ? "—"
    : new Intl.NumberFormat("en-US").format(value);
}

export function StakingSection({ address }: { address?: Address }) {
  const { chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const staking = useStakingData();
  const refetchStaking = staking.refetch;

  const [hash, setHash] = useState<Hash>();
  const [pending, setPending] = useState<string | null>(null);
  const [confirmingEmergency, setConfirmingEmergency] = useState(false);

  const onWrongChain =
    chainId !== undefined && chainId !== STAKING_CHAIN_ID;
  const isOwner = sameAddress(address, staking.owner);
  const canWrite = isOwner && !onWrongChain;

  const receipt = useWaitForTransactionReceipt({
    hash,
    chainId: STAKING_CHAIN_ID,
    query: { enabled: Boolean(hash) },
  });
  const settled = Boolean(hash) && (receipt.isSuccess || receipt.isError);
  const busy = Boolean(pending) && !settled;
  const handledSuccess = useRef<Hash | undefined>(undefined);
  const handledError = useRef<Hash | undefined>(undefined);

  async function run(label: string, action: () => Promise<Hash>) {
    if (busy) return;
    setHash(undefined);
    setPending(label);
    try {
      const txHash = await action();
      setHash(txHash);
      toast.loading(`${label} submitted`, {
        id: txHash,
        description: "Waiting for confirmation…",
      });
    } catch (error) {
      setPending(null);
      toast.error(`${label} failed`, { description: txError(error) });
    }
  }

  async function togglePause() {
    await run(staking.paused ? "Resume staking" : "Pause staking", () => {
      const functionName = staking.paused ? "unpause" : "pause";
      return writeContractAsync({
        address: STAKING_ADDRESS,
        abi: stakingAbi,
        functionName,
        chainId: STAKING_CHAIN_ID,
      });
    });
  }

  async function updateEmergencyExit(enabled: boolean) {
    setConfirmingEmergency(false);
    await run(
      enabled ? "Turn on emergency exit" : "Turn off emergency exit",
      () =>
        writeContractAsync({
          address: STAKING_ADDRESS,
          abi: stakingAbi,
          functionName: "setEmergencyExit",
          args: [enabled],
          chainId: STAKING_CHAIN_ID,
        }),
    );
  }

  async function updateTier(
    tier: StakingTier,
    duration: number,
    active: boolean,
  ) {
    await run(`Update tier ${tier.id + 1}`, () =>
      writeContractAsync({
        address: STAKING_ADDRESS,
        abi: stakingAbi,
        functionName: "setTier",
        args: [BigInt(tier.id), duration, active],
        chainId: STAKING_CHAIN_ID,
      }),
    );
  }

  async function addTier(duration: number) {
    await run("Add tier", () =>
      writeContractAsync({
        address: STAKING_ADDRESS,
        abi: stakingAbi,
        functionName: "addTier",
        args: [duration],
        chainId: STAKING_CHAIN_ID,
      }),
    );
  }

  async function returnStakedNft(tokenId: bigint, recipient: Address) {
    await run("Return staked NFT", () =>
      writeContractAsync({
        address: STAKING_ADDRESS,
        abi: stakingAbi,
        functionName: "returnStakedNft",
        args: [tokenId, recipient],
        chainId: STAKING_CHAIN_ID,
      }),
    );
  }

  async function switchToStakingChain() {
    try {
      await switchChainAsync({ chainId: STAKING_CHAIN_ID });
    } catch (error) {
      toast.error("Could not switch network", { description: txError(error) });
    }
  }

  useEffect(() => {
    if (!hash || !receipt.isSuccess || handledSuccess.current === hash) return;
    handledSuccess.current = hash;
    if (receipt.data?.status === "reverted") {
      toast.error("Transaction reverted", { id: hash });
    } else {
      toast.success("Transaction confirmed", {
        id: hash,
        description: "The staking contract has been updated.",
      });
    }
    void refetchStaking();
  }, [hash, receipt.isSuccess, receipt.data, refetchStaking]);

  useEffect(() => {
    if (
      !hash ||
      !receipt.isError ||
      !receipt.error ||
      handledError.current === hash
    ) {
      return;
    }
    handledError.current = hash;
    toast.error("Transaction failed", {
      id: hash,
      description: txError(receipt.error),
    });
  }, [hash, receipt.isError, receipt.error]);

  const accessLabel = IS_STAKING_CONFIGURED
    ? address
      ? onWrongChain
        ? "Wrong network"
        : isOwner
          ? "Owner"
          : "View only"
      : "Connect wallet"
    : "Not configured";

  const accessTone: Tone = IS_STAKING_CONFIGURED
    ? isOwner && !onWrongChain
      ? "mint"
      : onWrongChain
        ? "warn"
        : "muted"
    : "warn";

  const stakingState: {
    tone: "danger" | "warn" | "mint";
    label: string;
  } = staking.emergencyExit
    ? { tone: "danger", label: "Emergency exit" }
    : staking.paused
      ? { tone: "warn", label: "Paused" }
      : { tone: "mint", label: "Live" };

  return (
    <section id="staking" className="scroll-mt-[150px] lg:scroll-mt-24">
      <SectionHeader
        index="04"
        title="Staking"
        description="The NFT staking contract. Set the lock periods, pause new stakes, or switch on the emergency exit. Only the emergency exit lets the owner move a staked NFT."
        status={<StatusPill tone={accessTone}>{accessLabel}</StatusPill>}
      />

      <div className="mt-5 space-y-4">
        {IS_STAKING_CONFIGURED ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <MiniStat
                label="NFTs staked"
                value={
                  staking.totalStaked !== undefined
                    ? formatInteger(staking.totalStaked)
                    : "—"
                }
                tone="mint"
              />
              <MiniStat
                label="Active periods"
                value={`${staking.tiers.filter((tier) => tier.active).length} / ${staking.tiers.length}`}
              />
              <MiniStat
                label="State"
                value={stakingState.label}
                tone={stakingState.tone}
              />
            </div>

            <Panel sheen>
              <CardHeading
                icon={Coins}
                title="Contract"
                description="Rules the contract enforces for everyone, including the owner. They are fixed in code."
                aside={
                  <StatusPill tone={stakingState.tone}>
                    {stakingState.label}
                  </StatusPill>
                }
              />
              <div className="mt-4 grid gap-x-6 sm:grid-cols-2">
                <KeyValueRow
                  label="Contract"
                  value={shortAddress(STAKING_ADDRESS, 5)}
                  tone="brand"
                />
                <KeyValueRow
                  label="Owner"
                  value={shortAddress(staking.owner, 5)}
                />
                <KeyValueRow
                  label="Network"
                  value={`${stakingChain.name} · ${STAKING_CHAIN_ID}`}
                />
                <KeyValueRow
                  label="Lock range"
                  value={`${formatStakingDuration(staking.limits.minDuration)} – ${formatStakingDuration(staking.limits.maxDuration)}`}
                />
                <KeyValueRow
                  label="Max periods"
                  value={String(staking.limits.maxTiers)}
                />
              </div>
              <a
                href={explorerAddressFor(STAKING_CHAIN_ID, STAKING_ADDRESS)}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-[10px] font-semibold text-brand transition hover:text-brand-soft"
              >
                View on the explorer
              </a>
            </Panel>
          </>
        ) : (
          <Notice
            tone="warn"
            title="The staking contract is not configured"
            body={
              <>
                Deploy <span className="font-mono">ElyziumaStaking</span>, set{" "}
                <span className="font-mono">NEXT_PUBLIC_STAKING_ADDRESS</span>{" "}
                to its address, and rebuild. The other sections stay available.
              </>
            }
          />
        )}

        {IS_STAKING_CONFIGURED && !address ? (
          <ConnectPrompt
            title="Connect the staking owner wallet"
            body="Reading is open to everyone. Changing periods, pausing, or switching on the emergency exit needs the contract owner's wallet."
          />
        ) : null}

        {IS_STAKING_CONFIGURED && address && onWrongChain ? (
          <Notice
            tone="warn"
            title={`Switch to ${stakingChain.name}`}
            body="The staking contract lives on a different network than your wallet."
            action={
              <button
                type="button"
                onClick={() => void switchToStakingChain()}
                className="btn-ghost h-9 px-4 text-[11px]"
              >
                Switch network
              </button>
            }
          />
        ) : null}

        {IS_STAKING_CONFIGURED &&
        address &&
        !onWrongChain &&
        staking.loaded &&
        !isOwner ? (
          <Notice
            tone="info"
            title="View only"
            body={`This wallet is not the staking owner. The owner is ${shortAddress(staking.owner, 6)}.`}
          />
        ) : null}

        {IS_STAKING_CONFIGURED ? (
          <>
            <TxBar
              hash={hash}
              settled={settled}
              href={hash ? explorerTxFor(STAKING_CHAIN_ID, hash) : undefined}
              label={pending ? `${pending}: waiting for confirmation…` : undefined}
            />

            <StakingPeriodsPanel
              tiers={staking.tiers}
              limits={staking.limits}
              loaded={staking.loaded}
              disabled={!canWrite || busy}
              onSave={updateTier}
              onAdd={addTier}
            />

            <div className="grid gap-4 lg:grid-cols-2">
              <Panel>
                <CardHeading
                  icon={staking.paused ? Play : Pause}
                  title="Pause new stakes"
                  description="Stops new stakes. NFTs that are already staked can still be unstaked once their period ends."
                />
                <button
                  type="button"
                  onClick={() => void togglePause()}
                  disabled={!canWrite || busy}
                  className="btn-ghost mt-4 h-11 w-full text-xs"
                >
                  {busy && pending?.includes("staking") ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : staking.paused ? (
                    <Play className="size-3.5" />
                  ) : (
                    <Pause className="size-3.5" />
                  )}
                  {staking.paused ? "Resume staking" : "Pause staking"}
                </button>
              </Panel>

              <Panel>
                <CardHeading
                  icon={ShieldAlert}
                  title="Emergency exit"
                  description="A safety valve for stakers. While on, locked NFTs can leave immediately, new stakes are closed, and the owner can return a staked NFT to a chosen wallet."
                  aside={
                    <Switch
                      checked={staking.emergencyExit}
                      disabled={!canWrite || busy}
                      label="Emergency exit"
                      onCheckedChange={(enabled) => {
                        if (enabled) {
                          setConfirmingEmergency(true);
                        } else {
                          void updateEmergencyExit(false);
                        }
                      }}
                    />
                  }
                />
                {confirmingEmergency ? (
                  <div className="mt-4 rounded-2xl border border-danger/25 bg-danger/[0.05] p-4">
                    <p className="flex items-start gap-2 text-[11px] leading-5 text-danger">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                      Stakers will be able to exit right away, new stakes will be
                      closed, and you will be able to return a staked NFT to a
                      wallet you choose. Only turn this on if staking must stop,
                      for example after a bug or a compromised wallet.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => void updateEmergencyExit(true)}
                        disabled={!canWrite || busy}
                        className="h-10 flex-1 rounded-full border border-danger/40 bg-danger/10 text-[11px] font-semibold text-danger transition hover:bg-danger/15 disabled:opacity-50"
                      >
                        Turn on emergency exit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingEmergency(false)}
                        className="btn-ghost h-10 px-4 text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}
              </Panel>
            </div>

            <Panel>
              <CardHeading
                icon={Undo2}
                title="Return a staked NFT"
                description="Emergency-only. Move a staked NFT out of escrow to the wallet you enter, which does not have to be the wallet that staked it."
                aside={
                  <StatusPill
                    tone={staking.emergencyExit ? "danger" : "muted"}
                  >
                    {staking.emergencyExit ? "Available" : "Emergency off"}
                  </StatusPill>
                }
              />
              {staking.emergencyExit ? (
                <ReturnStakedNftForm
                  disabled={!canWrite || busy}
                  onReturn={returnStakedNft}
                />
              ) : (
                <p className="mt-4 rounded-2xl border border-paper/10 bg-ink/40 px-4 py-3 text-[11px] leading-5 text-paper-mute">
                  Turn on the emergency exit to unlock this action. It is
                  deliberately unavailable during normal staking.
                </p>
              )}
            </Panel>
          </>
        ) : null}
      </div>
    </section>
  );
}

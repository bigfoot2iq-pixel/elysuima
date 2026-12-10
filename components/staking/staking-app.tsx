"use client";

import { useMemo, useState } from "react";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useSwitchChain } from "wagmi";
import { NftGrid } from "@/components/staking/nft-grid";
import {
  CollectionProgress,
  PeriodPicker,
  StakingActionBar,
  StakingAlert,
  type StakingButtonAction,
} from "@/components/staking/staking-controls";
import {
  useStakingData,
  type StakingData,
} from "@/hooks/use-staking-data";
import {
  useStakingFlow,
  type StakingFlow,
} from "@/hooks/use-staking-flow";
import { getElysiumChain } from "@/lib/chains";
import {
  explorerAddress,
  STAKING_ADDRESS,
  STAKING_CHAIN_ID,
} from "@/lib/config";
import {
  defaultTierId,
  formatDuration,
  formatUnlockTime,
} from "@/lib/staking/format";
import {
  buildStakingItems,
  selectStakingBatch,
  toggleStakingSelection,
  type StakingItem,
  type StakingTab,
} from "@/lib/staking/model";

const stakingChain = getElysiumChain(STAKING_CHAIN_ID);

function StakingDashboard({
  data,
  flow,
  selected,
  onSelectedChange,
  onConnect,
  onSwitchChain,
}: {
  data: StakingData;
  flow: StakingFlow;
  selected: Set<string>;
  onSelectedChange: (selected: Set<string>) => void;
  onConnect: () => void;
  onSwitchChain: () => void;
}) {
  const [tab, setTab] = useState<StakingTab>("all");
  const [selectedTierId, setSelectedTierId] = useState<number>();
  const connected = Boolean(data.address);
  const wrongChain = connected && data.chainId !== STAKING_CHAIN_ID;
  const stakingHalted =
    data.emergencyExit || data.paused || data.transferBlocked;
  const selectedTier = useMemo(
    () =>
      data.tiers.find((tier) => tier.id === selectedTierId && tier.active) ??
      data.tiers.find((tier) => tier.id === defaultTierId(data.tiers)),
    [data.tiers, selectedTierId],
  );
  const items = useMemo(
    () => buildStakingItems(data.available, data.stakes, data.now),
    [data.available, data.stakes, data.now],
  );

  function isEligible(item: StakingItem) {
    return item.status === "available"
      ? !stakingHalted
      : item.status !== "locked" || data.emergencyExit;
  }

  const { kind: selectedKind, items: selectedItems } = selectStakingBatch(
    items,
    selected,
    isEligible,
    data.maxBatch,
  );
  const batchSelection = new Set(
    selectedItems.map((item) => item.key),
  );
  const count = selectedItems.length;
  const idleAction = { busy: false, disabled: false };

  let buttonAction: StakingButtonAction;
  if (flow.busy) {
    buttonAction = {
      kind: "none",
      label:
        flow.phase === "switching"
          ? "Switching network…"
          : flow.phase === "confirming"
            ? "Confirm in your wallet…"
            : flow.action === "approve"
              ? "Approving…"
              : flow.action === "revoke"
                ? "Revoking…"
                : flow.action === "stake"
                  ? "Staking…"
                  : "Unstaking…",
      busy: true,
      disabled: true,
    };
  } else if (selectedKind === "unstake") {
    buttonAction = {
      ...idleAction,
      kind: "unstake",
      label: `Unstake ${count}`,
    };
  } else if (wrongChain) {
    buttonAction = {
      ...idleAction,
      kind: "switch",
      label: `Switch to ${stakingChain.label}`,
    };
  } else if (data.transferBlocked) {
    buttonAction = {
      ...idleAction,
      kind: "none",
      label: "Collection blocks staking",
      disabled: true,
    };
  } else if (data.emergencyExit) {
    buttonAction = {
      ...idleAction,
      kind: "none",
      label: "Staking is closed",
      disabled: true,
    };
  } else if (data.paused) {
    buttonAction = {
      ...idleAction,
      kind: "none",
      label: "Staking is paused",
      disabled: true,
    };
  } else if (selectedTier) {
    if (data.approvalKnown) {
      buttonAction = data.approved
        ? {
            ...idleAction,
            kind: "stake",
            label: `Stake ${count} NFT${count === 1 ? "" : "s"}`,
          }
        : {
            ...idleAction,
            kind: "approve",
            label: `Approve & stake ${count} NFT${count === 1 ? "" : "s"}`,
          };
    } else {
      buttonAction = {
        ...idleAction,
        kind: "none",
        label: "Checking approval…",
        disabled: true,
      };
    }
  } else {
    buttonAction = {
      ...idleAction,
      kind: "none",
      label: "Choose a period",
      disabled: true,
    };
  }

  async function handleAction() {
    if (buttonAction.disabled) return;
    const tokenIds = selectedItems.map((item) => item.tokenId);
    switch (buttonAction.kind) {
      case "switch":
        onSwitchChain();
        return;
      case "approve":
      case "stake":
        if (selectedTier) await flow.stake(tokenIds, selectedTier);
        return;
      case "unstake":
        await flow.unstake(tokenIds);
        return;
      default:
        return;
    }
  }

  const transactionSettled = flow.phase === "success" || flow.phase === "error";
  const showPeriods =
    connected &&
    data.configured &&
    data.available.length > 0 &&
    !stakingHalted &&
    tab !== "staked";
  const collectionState = data.emergencyExit
    ? "closed"
    : data.paused
      ? "paused"
      : "live";

  return (
    <div className="section-shell relative pb-14 pt-10 sm:pb-16 sm:pt-14">
      <div className="mx-auto max-w-4xl">
        <header className="animate-rise">
          <h1 className="font-display text-[clamp(2rem,5vw,3rem)] font-extrabold leading-none tracking-[-0.04em] text-paper">
            Stake your Elyziuma
          </h1>
          <p className="mt-3 max-w-md text-[15px] leading-7 text-paper-dim">
            Lock them for a period you choose. When it ends, take them back.
          </p>
        </header>
        <div className="mt-8 space-y-4">
          {data.configured ? (
            <CollectionProgress
              staked={data.totalStaked}
              total={data.nftSupply}
              state={collectionState}
              error={data.statsError}
              stakedByUser={connected ? data.stakes.length : undefined}
              connected={connected}
              walletLoading={connected && data.loadingWallet}
            />
          ) : null}
          {data.paused ? (
            <StakingAlert tone="warn">
              New stakes are paused. You can still unstake NFTs that have
              finished.
            </StakingAlert>
          ) : data.transferBlocked ? (
            <StakingAlert tone="danger">
              Staking is blocked for this collection. OpenSea&apos;s transfer policy
              only lets approved operators move these NFTs, and the staking
              contract is not on the allowlist. The collection owner has to allow{" "}
              <span className="font-mono text-paper">
                {STAKING_ADDRESS.slice(0, 6)}…{STAKING_ADDRESS.slice(-4)}
              </span>{" "}
              as an operator before staking can work.
            </StakingAlert>
          ) : null}
          <NftGrid
            items={items}
            tab={tab}
            onTabChange={(nextTab) => {
              if (nextTab !== tab) {
                setTab(nextTab);
                onSelectedChange(new Set());
              }
            }}
            configured={data.configured}
            connected={connected}
            loading={connected && data.loadingWallet && items.length === 0}
            error={data.holdingsError}
            now={data.now}
            selected={batchSelection}
            selectedKind={selectedKind}
            limit={data.maxBatch}
            eligible={isEligible}
            busy={flow.busy}
            onToggle={(item) => {
              onSelectedChange(
                toggleStakingSelection(
                  batchSelection,
                  selectedKind,
                  item,
                  data.maxBatch,
                ),
              );
            }}
            onSelectMany={(keys) => onSelectedChange(new Set(keys))}
            onClear={() => onSelectedChange(new Set())}
            onRetry={() => void data.refetchHoldings()}
            onConnect={onConnect}
            toolbar={
              showPeriods ? (
                <PeriodPicker
                  tiers={data.tiers}
                  loading={data.configured && data.loadingGlobals}
                  now={data.now || undefined}
                  selectedId={selectedTier?.id}
                  disabled={flow.busy || selectedKind === "unstake"}
                  onSelect={setSelectedTierId}
                />
              ) : undefined
            }
          />
          {data.configured ? (
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1 text-xs text-paper-mute">
              <p className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 shrink-0 text-brand" />
                Staked NFTs are held by the contract. During normal staking, only
                your wallet can unstake them.
              </p>
              <div className="flex items-center gap-4">
                <a
                  href={explorerAddress(STAKING_ADDRESS)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 transition hover:text-brand"
                >
                  View contract <ArrowUpRight className="size-3" />
                </a>
                {data.approved && !flow.busy ? (
                  <button
                    type="button"
                    onClick={() => void flow.revoke()}
                    className="transition hover:text-danger"
                  >
                    Revoke approval
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
        {selectedKind ? (
          <StakingActionBar
            key={selectedKind}
            mode={selectedKind}
            early={selectedItems.some((item) => item.status === "locked")}
            count={selectedItems.length}
            limit={data.maxBatch}
            periodLabel={
              selectedTier ? formatDuration(selectedTier.duration) : undefined
            }
            unlocksLabel={
              selectedTier && data.now
                ? formatUnlockTime(data.now + selectedTier.duration)
                : undefined
            }
            needsApproval={data.approvalKnown && !data.approved}
            action={buttonAction}
            error={flow.error}
            hash={flow.hash}
            txSettled={transactionSettled}
            onAction={() => void handleAction()}
          />
        ) : null}
      </div>
    </div>
  );
}

export function StakingApp() {
  const data = useStakingData();
  const { openConnectModal } = useConnectModal();
  const { switchChainAsync } = useSwitchChain();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const flow = useStakingFlow({
    nftAddress: data.nftAddress,
    approved: data.approved,
    onSettled: data.refresh,
    onConfirmed: (action) => {
      if (action === "stake" || action === "unstake") {
        setSelected(new Set());
      }
    },
  });

  async function switchToStakingChain() {
    try {
      await switchChainAsync({ chainId: STAKING_CHAIN_ID });
    } catch {
      toast.error("Could not switch network", {
        description: `Add ${stakingChain.name} to your wallet and try again.`,
      });
    }
  }

  return (
    <StakingDashboard
      data={data}
      flow={flow}
      selected={selected}
      onSelectedChange={setSelected}
      onConnect={() => openConnectModal?.()}
      onSwitchChain={() => void switchToStakingChain()}
    />
  );
}

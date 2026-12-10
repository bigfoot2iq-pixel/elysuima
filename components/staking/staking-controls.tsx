"use client";

import type { ReactNode } from "react";
import type { Hash } from "viem";
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  LoaderCircle,
  LockKeyhole,
  LockOpen,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { explorerTx } from "@/lib/config";
import { formatPercent } from "@/lib/format";
import {
  formatDuration,
  formatInteger,
  formatUnlockTime,
} from "@/lib/staking/format";
import type {
  StakingSelectionKind,
  StakingTier,
} from "@/lib/staking/model";
import { cn } from "@/lib/utils";

export type StakingButtonAction = {
  kind: "none" | "approve" | "stake" | "unstake" | "switch";
  label: string;
  busy: boolean;
  disabled: boolean;
};

export function StakingError({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-1.5 text-xs leading-5 text-danger"
    >
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
      {message}
    </p>
  );
}

export function StakingAlert({
  tone,
  children,
}: {
  tone: "warn" | "danger";
  children: ReactNode;
}) {
  return (
    <p
      role="status"
      className={cn(
        "rounded-xl border px-4 py-3 text-sm leading-6",
        tone === "warn"
          ? "border-warn/25 bg-warn/[0.06] text-warn"
          : "border-danger/25 bg-danger/[0.06] text-danger",
      )}
    >
      {children}
    </p>
  );
}

function ActionIcon({ action }: { action: StakingButtonAction }) {
  if (action.busy) return <LoaderCircle className="size-4 animate-spin" />;
  if (action.kind === "approve") return <ShieldCheck className="size-4" />;
  if (action.kind === "stake") return <LockKeyhole className="size-4" />;
  if (action.kind === "unstake") return <LockOpen className="size-4" />;
  return null;
}

export function StakingActionBar({
  mode,
  early,
  count,
  limit,
  periodLabel,
  unlocksLabel,
  needsApproval,
  action,
  error,
  hash,
  txSettled,
  onAction,
}: {
  mode: StakingSelectionKind;
  early: boolean;
  count: number;
  limit: number;
  periodLabel?: string;
  unlocksLabel?: string;
  needsApproval: boolean;
  action: StakingButtonAction;
  error: string | null;
  hash?: Hash;
  txSettled: boolean;
  onAction: () => void;
}) {
  const countLabel = `${count} NFT${count === 1 ? "" : "s"}`;
  const isUnstake = mode === "unstake";

  return (
    <div className="sticky bottom-[max(16px,env(safe-area-inset-bottom))] z-30 mt-5">
      <div className="rounded-2xl border border-paper/12 bg-ink-2/95 p-3.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="min-w-0">
            {isUnstake ? (
              <>
                <p className="text-base font-semibold text-paper">
                  Unstake {countLabel}
                  {count >= limit ? " (max per transaction)" : ""}
                </p>
                <p className="mt-0.5 text-xs text-paper-mute">
                  {early
                    ? "Emergency exit is on. These return to your wallet before their lock ends."
                    : "They go straight back to your wallet."}
                </p>
              </>
            ) : (
              <>
                <p className="text-base font-semibold text-paper">
                  {countLabel} selected
                  {count >= limit ? " (max per transaction)" : ""}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-paper-mute">
                  {periodLabel ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-brand/30 bg-brand/10 px-2 py-0.5 font-medium text-brand-soft">
                      <LockKeyhole className="size-3" aria-hidden={true} />
                      {periodLabel}
                    </span>
                  ) : null}
                  {unlocksLabel ? (
                    <span className="truncate">unlocks {unlocksLabel}</span>
                  ) : null}
                </div>
              </>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={onAction}
              disabled={action.disabled}
              aria-busy={action.busy}
              className="btn-primary flex-1 px-7 sm:min-w-[190px] sm:flex-none"
            >
              <ActionIcon action={action} />
              {action.label}
            </button>
          </div>
        </div>
        {!needsApproval || action.busy || isUnstake ? null : (
          <p className="mt-2.5 text-xs text-paper-mute">
            One click starts both: approve the collection, then the stake is sent
            as soon as the approval lands.
          </p>
        )}
        {error ? (
          <div className="mt-2.5">
            <StakingError message={error} />
          </div>
        ) : null}
        {hash && !txSettled ? (
          <a
            href={explorerTx(hash)}
            target="_blank"
            rel="noreferrer"
            className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-brand transition hover:text-brand-soft"
          >
            Watch the transaction <ArrowUpRight className="size-3" />
          </a>
        ) : null}
      </div>
    </div>
  );
}

export function PeriodPicker({
  tiers,
  loading,
  now,
  selectedId,
  disabled,
  onSelect,
}: {
  tiers: StakingTier[];
  loading: boolean;
  now?: number;
  selectedId?: number;
  disabled: boolean;
  onSelect: (id: number) => void;
}) {
  const activeTiers = tiers.filter((tier) => tier.active);
  const selectedTier = activeTiers.find((tier) => tier.id === selectedId);

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Loading lock periods">
        <div className="h-4 w-24 animate-pulse rounded bg-paper/[0.05]" />
        <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="h-[46px] animate-pulse rounded-xl bg-paper/[0.05]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (activeTiers.length === 0) {
    return (
      <p className="text-sm text-warn">
        No staking periods are open right now. Check back soon.
      </p>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p
          id="period-label"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-paper"
        >
          <LockKeyhole
            className="size-3.5 text-brand"
            aria-hidden={true}
          />
          Lock for
        </p>
        <p className="text-xs text-paper-mute">
          Applies to every NFT you stake
        </p>
      </div>
      <div
        role="radiogroup"
        aria-labelledby="period-label"
        className="mt-2.5 grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2"
      >
        {activeTiers.map((tier) => {
          const selected = tier.id === selectedId;
          return (
            <button
              key={tier.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onSelect(tier.id)}
              className={cn(
                "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:cursor-not-allowed disabled:opacity-60",
                selected
                  ? "border-transparent bg-gradient-to-br from-brand to-brand-soft text-ink shadow-[0_12px_28px_-14px_rgba(52,183,221,0.85)]"
                  : "border-paper/10 bg-paper/[0.03] text-paper hover:border-paper/25 hover:bg-paper/[0.06]",
              )}
            >
              <span className="whitespace-nowrap text-sm font-semibold">
                {formatDuration(tier.duration)}
              </span>
              <span
                aria-hidden={true}
                className={cn(
                  "flex size-4 shrink-0 items-center justify-center rounded-full transition",
                  selected
                    ? "bg-ink/85 text-brand-soft"
                    : "border border-paper/20 text-transparent",
                )}
              >
                <Check className="size-2.5" strokeWidth={4} />
              </span>
            </button>
          );
        })}
      </div>
      <p
        aria-live="polite"
        className="mt-2.5 flex items-center gap-1.5 text-xs text-paper-mute"
      >
        <CalendarClock
          className="size-3.5 shrink-0 text-brand"
          aria-hidden={true}
        />
        {selectedTier && now ? (
          <span>
            Your NFTs stay locked until{" "}
            <span className="font-medium text-paper-dim">
              {formatUnlockTime(now + selectedTier.duration)}
            </span>
          </span>
        ) : selectedTier ? (
          <span>
            Locked for{" "}
            <span className="font-medium text-paper-dim">
              {formatDuration(selectedTier.duration)}
            </span>
          </span>
        ) : (
          <span>Pick a lock period to continue.</span>
        )}
      </p>
    </div>
  );
}

const COLLECTION_STATES = {
  live: {
    label: "Live",
    dot: "bg-mint shadow-[0_0_8px_rgba(125,240,196,0.7)]",
    text: "text-mint",
  },
  paused: {
    label: "Paused",
    dot: "bg-warn shadow-[0_0_8px_rgba(245,180,91,0.7)]",
    text: "text-warn",
  },
  closed: {
    label: "Closed",
    dot: "bg-danger shadow-[0_0_8px_rgba(255,122,122,0.7)]",
    text: "text-danger",
  },
} as const;

export function CollectionProgress({
  staked,
  total,
  state,
  error = false,
  stakedByUser,
  connected = false,
  walletLoading = false,
}: {
  staked?: bigint;
  total?: bigint;
  state: keyof typeof COLLECTION_STATES;
  error?: boolean;
  stakedByUser?: number;
  connected?: boolean;
  walletLoading?: boolean;
}) {
  const stakedCount = staked ?? 0n;
  const totalCount = total ?? 0n;
  const hasTotals =
    staked !== undefined && total !== undefined && total > 0n;
  const clampedStaked = hasTotals
    ? stakedCount > totalCount
      ? totalCount
      : stakedCount < 0n
        ? 0n
        : stakedCount
    : 0n;
  const percentage = hasTotals
    ? Math.min(100, Number((1_000_000n * clampedStaked) / totalCount) / 10_000)
    : 0;
  const percentageLabel = hasTotals
    ? formatPercent(percentage / 100, percentage < 1 ? 2 : 1)
    : "—";
  const stateStyle = COLLECTION_STATES[state];

  return (
    <section
      aria-label="Collection staking progress"
      className="ink-panel animate-rise rounded-2xl p-5 [animation-delay:120ms] sm:p-6"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              aria-hidden={true}
              className={cn("size-1.5 rounded-full", stateStyle.dot)}
            />
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-paper-mute">
              Collection progress
            </p>
            <span
              className={cn(
                "font-mono text-[10px] uppercase tracking-[0.16em]",
                stateStyle.text,
              )}
            >
              {stateStyle.label}
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-3">
            <p className="text-sm text-paper-dim">
              {hasTotals ? (
                <>
                  <span className="tabular font-mono text-paper">
                    {formatInteger(clampedStaked)}
                  </span>
                  <span className="mx-1 text-paper-mute">of</span>
                  <span className="tabular font-mono text-paper">
                    {formatInteger(totalCount)}
                  </span>
                  <span className="ml-1">staked</span>
                </>
              ) : (
                <span className="inline-flex items-center gap-2 text-paper-mute">
                  <span
                    aria-hidden={true}
                    className="size-1.5 animate-pulse rounded-full bg-brand"
                  />
                  {error
                    ? "Reconnecting to Elysium…"
                    : "Reading staking totals…"}
                </span>
              )}
            </p>
            <p className="tabular font-mono text-sm font-medium text-paper">
              {percentageLabel}
            </p>
          </div>
          <div
            role="progressbar"
            aria-label="Elyziuma NFTs staked"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={
              hasTotals ? Math.round(100 * percentage) / 100 : undefined
            }
            aria-valuetext={
              hasTotals
                ? `${percentageLabel} of the collection staked: ${formatInteger(clampedStaked)} of ${formatInteger(totalCount)} Elyziuma`
                : "Reading staking totals"
            }
            aria-busy={!hasTotals}
            className={cn(
              "mt-2 h-2 overflow-hidden rounded-full bg-paper/[0.07]",
              !hasTotals && "animate-pulse",
            )}
          >
            {hasTotals && percentage > 0 ? (
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand to-mint transition-[width] duration-700 ease-out"
                style={{ width: `${percentage}%` }}
              />
            ) : null}
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-paper/[0.08] pt-4 sm:shrink-0 sm:flex-col sm:items-end sm:justify-center sm:gap-1 sm:self-stretch sm:border-l sm:border-t-0 sm:pl-8 sm:pt-0">
          <p className="text-xs text-paper-mute">Your staked NFTs</p>
          <p
            aria-live="polite"
            className={cn(
              "tabular font-mono text-2xl font-semibold leading-none tracking-[-0.03em]",
              connected ? "text-paper" : "text-paper/25",
              walletLoading && "animate-pulse",
            )}
          >
            {connected ? formatInteger(stakedByUser) : "—"}
          </p>
        </div>
      </div>
    </section>
  );
}

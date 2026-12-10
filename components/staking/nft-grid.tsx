"use client";

import Image from "next/image";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import {
  Check,
  Inbox,
  LockKeyhole,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { collectionThumbUrl } from "@/lib/collection/art";
import { LINKS } from "@/lib/config";
import {
  formatCountdownParts,
  formatUnlockTime,
} from "@/lib/staking/format";
import {
  stakingActionFor,
  type StakingItem,
  type StakingSelectionKind,
  type StakingTab,
} from "@/lib/staking/model";
import { cn } from "@/lib/utils";

const TABS: readonly { id: StakingTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "available", label: "Available" },
  { id: "staked", label: "Staked" },
];

function NftImage({
  tokenId,
  sizes,
  className,
}: {
  tokenId: bigint;
  sizes: string;
  className?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  return (
    <div
      className={cn(
        "relative aspect-square w-full overflow-hidden bg-ink-3",
        className,
      )}
    >
      {loaded || failed ? null : (
        <div
          aria-hidden={true}
          className="animate-shimmer absolute inset-0 bg-gradient-to-r from-ink-3 via-ink-4 to-ink-3"
        />
      )}
      {failed ? (
        <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-paper-mute">
          #{tokenId.toString()}
        </div>
      ) : (
        <Image
          key={retry}
          src={collectionThumbUrl(tokenId)}
          alt={`Elyziuma #${tokenId.toString()}`}
          fill={true}
          sizes={sizes}
          unoptimized={true}
          onLoad={() => setLoaded(true)}
          onError={() => {
            if (retry >= 2) {
              setFailed(true);
            } else {
              window.setTimeout(
                () => setRetry((current) => current + 1),
                1_000 * (retry + 1),
              );
            }
          }}
          className={cn(
            "object-cover transition-opacity duration-500",
            loaded ? "opacity-100" : "opacity-0",
          )}
        />
      )}
    </div>
  );
}

function CountdownBadge(
  props:
    | { ready: true; unlockAt?: never; now?: never }
    | { ready?: false; unlockAt: number; now: number },
) {
  const className =
    "pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-center rounded-[10px] border bg-ink/70 px-1.5 py-1 font-mono text-[11px] leading-4 backdrop-blur-sm sm:text-xs";

  if (props.ready) {
    return (
      <span className={cn(className, "border-paper/10 font-medium text-paper")}>
        Unlocked
      </span>
    );
  }

  const parts = props.now
    ? formatCountdownParts(props.unlockAt - props.now)
    : null;
  return (
    <span
      className={cn(
        className,
        "tabular gap-x-1 whitespace-nowrap border-paper/10",
      )}
    >
      {parts ? (
        parts.map((part) => (
          <span key={part.unit}>
            <span className="font-medium text-paper">{part.value}</span>
            <span className="text-paper-dim">{part.unit}</span>
          </span>
        ))
      ) : (
        <span className="text-paper-mute">—</span>
      )}
    </span>
  );
}

function NftCard({
  item,
  now,
  selected,
  interactive,
  disabled,
  onToggle,
}: {
  item: StakingItem;
  now: number;
  selected: boolean;
  interactive: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const { status, stake } = item;
  const artwork = (
    <span
      title={
        status === "locked" && stake
          ? `Unlocks ${formatUnlockTime(stake.unlockAt)}`
          : undefined
      }
      className={cn(
        "relative block overflow-hidden rounded-xl border transition",
        selected ? "border-brand ring-2 ring-brand/60" : "border-paper/10",
      )}
    >
      <NftImage
        tokenId={item.tokenId}
        sizes="(min-width: 1024px) 200px, (min-width: 640px) 30vw, 50vw"
        className={status === "locked" ? "opacity-75" : undefined}
      />
      {status === "locked" && stake ? (
        <CountdownBadge unlockAt={stake.unlockAt} now={now} />
      ) : status === "ready" ? (
        <CountdownBadge ready={true} />
      ) : null}
      {interactive ? (
        <span
          aria-hidden={true}
          className={cn(
            "absolute right-2 top-2 flex size-5 items-center justify-center rounded-full border transition sm:size-6",
            selected
              ? "border-brand bg-brand text-ink"
              : "border-paper/40 bg-ink/50 text-transparent",
          )}
        >
          <Check className="size-3 sm:size-3.5" strokeWidth={3} />
        </span>
      ) : null}
    </span>
  );
  const caption = (
    <span className="mt-2 flex items-center justify-between gap-2 px-0.5 text-xs sm:text-sm">
      <span className="font-mono font-medium text-paper">#{item.key}</span>
      {status === "locked" ? (
        <LockKeyhole
          aria-hidden={true}
          className="size-3 shrink-0 text-paper-mute"
        />
      ) : null}
    </span>
  );

  return (
    <li>
      {interactive ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={selected}
          aria-label={`Elyziuma #${item.key}${status === "ready" ? ", unlocked" : ""}`}
          disabled={disabled}
          onClick={onToggle}
          className={cn(
            "block w-full text-left focus-visible:outline-none [&:focus-visible>span:first-child]:ring-2 [&:focus-visible>span:first-child]:ring-brand/70",
            disabled && !selected && "cursor-not-allowed opacity-50",
          )}
        >
          {artwork}
          {caption}
        </button>
      ) : (
        <div
          aria-label={
            status === "ready"
              ? `Elyziuma #${item.key}, unlocked`
              : status === "locked" && stake
                ? `Elyziuma #${item.key}, locked until ${formatUnlockTime(stake.unlockAt)}`
                : `Elyziuma #${item.key}, staking unavailable`
          }
        >
          {artwork}
          {caption}
        </div>
      )}
    </li>
  );
}

function EmptyPanel({
  icon,
  title,
  body,
  action,
  tone = "brand",
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
  tone?: "brand" | "warn";
}) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <span
        className={cn(
          "flex size-11 items-center justify-center rounded-full border",
          tone === "warn"
            ? "border-warn/30 bg-warn/10 text-warn"
            : "border-paper/10 bg-paper/[0.04] text-paper-dim",
        )}
      >
        {icon}
      </span>
      <p className="mt-4 text-base font-semibold text-paper">{title}</p>
      <p className="mx-auto mt-1.5 max-w-[40ch] text-sm leading-6 text-paper-dim">
        {body}
      </p>
      {action}
    </div>
  );
}

function EmptyCollection({
  tab,
  hasAny,
  onShowAvailable,
}: {
  tab: StakingTab;
  hasAny: boolean;
  onShowAvailable: () => void;
}) {
  if (hasAny) {
    if (tab === "available") {
      return (
        <EmptyPanel
          icon={<Check className="size-5" />}
          title="Everything is staked"
          body="You have no unstaked Elyziuma left in this wallet."
        />
      );
    }
    return (
      <EmptyPanel
        icon={<LockKeyhole className="size-5" />}
        title="Nothing staked yet"
        body="Stake an Elyziuma and it shows up here with its countdown."
        action={
          <button
            type="button"
            onClick={onShowAvailable}
            className="btn-ghost mt-6 px-5"
          >
            Pick NFTs to stake
          </button>
        }
      />
    );
  }

  return (
    <EmptyPanel
      icon={<Inbox className="size-5" />}
      title="No Elyziuma in this wallet"
      body="This wallet holds no Elyziuma right now. Get one to start staking."
      action={
        <a
          href={LINKS.kalos}
          target="_blank"
          rel="noreferrer"
          className="btn-ghost mt-6 px-5"
        >
          Find an Elyziuma
        </a>
      }
    />
  );
}

export function NftGrid({
  items,
  tab,
  onTabChange,
  configured,
  connected,
  loading,
  error,
  now,
  selected,
  selectedKind,
  limit,
  eligible,
  busy,
  onToggle,
  onSelectMany,
  onClear,
  onRetry,
  onConnect,
  toolbar,
}: {
  items: StakingItem[];
  tab: StakingTab;
  onTabChange: (tab: StakingTab) => void;
  configured: boolean;
  connected: boolean;
  loading: boolean;
  error: string | null;
  now: number;
  selected: Set<string>;
  selectedKind: StakingSelectionKind | null;
  limit: number;
  eligible: (item: StakingItem) => boolean;
  busy: boolean;
  onToggle: (item: StakingItem) => void;
  onSelectMany: (keys: string[]) => void;
  onClear: () => void;
  onRetry: () => void;
  onConnect: () => void;
  toolbar?: ReactNode;
}) {
  const counts: Record<StakingTab, number> = {
    all: items.length,
    available: items.filter((item) => item.status === "available").length,
    staked: items.filter((item) => item.status !== "available").length,
  };
  const visibleItems = items.filter(
    (item) =>
      tab === "all" ||
      (tab === "available"
        ? item.status === "available"
        : item.status !== "available"),
  );
  const eligibleItems = visibleItems.filter(eligible);
  const selectionAtLimit = selected.size >= limit;
  const showControls = configured && connected && !error;
  const readyCount = visibleItems.filter((item) => item.status === "ready").length;
  const groups = (["unstake", "stake"] as const)
    .map((kind) => ({
      kind,
      count: eligibleItems.filter((item) => stakingActionFor(item) === kind).length,
    }))
    .filter((group) => group.count > 0);

  const selectKind = (kind: StakingSelectionKind) => () =>
    onSelectMany(
      eligibleItems
        .filter((item) => stakingActionFor(item) === kind)
        .slice(0, limit)
        .map((item) => item.key),
    );
  const selectLabel = (count: number) =>
    count > limit ? `Select ${limit}` : "Select all";
  const bulkActions: { label: string; run: () => void }[] = [];

  if (selected.size > 0) {
    const group = groups.find((candidate) => candidate.kind === selectedKind);
    if (!group || selected.size >= Math.min(group.count, limit)) {
      bulkActions.push({ label: "Clear", run: onClear });
    } else {
      bulkActions.push({ label: selectLabel(group.count), run: selectKind(group.kind) });
    }
  } else if (groups.length === 1) {
    bulkActions.push({
      label: selectLabel(groups[0].count),
      run: selectKind(groups[0].kind),
    });
  } else {
    for (const group of groups) {
      bulkActions.push({
        label: group.kind === "unstake" ? "Select ready" : "Select available",
        run: selectKind(group.kind),
      });
    }
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const direction =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (direction === 0) return;
    event.preventDefault();
    const currentIndex = TABS.findIndex((candidate) => candidate.id === tab);
    const nextTab = TABS[(currentIndex + direction + TABS.length) % TABS.length];
    onTabChange(nextTab.id);
    document.getElementById(`stake-tab-${nextTab.id}`)?.focus();
  }

  return (
    <section aria-label="Your Elyziuma" className="glass rounded-3xl p-4 sm:p-6">
      {showControls ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter your NFTs"
            onKeyDown={handleTabKeyDown}
            className="inline-flex rounded-full border border-paper/10 bg-ink/50 p-1"
          >
            {TABS.map((candidate) => {
              const active = candidate.id === tab;
              return (
                <button
                  key={candidate.id}
                  id={`stake-tab-${candidate.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls="stake-panel"
                  tabIndex={active ? 0 : -1}
                  onClick={() => onTabChange(candidate.id)}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink sm:px-4",
                    active
                      ? "bg-gradient-to-br from-brand to-brand-soft text-ink shadow-[0_10px_24px_-14px_rgba(52,183,221,0.9)]"
                      : "text-paper-mute hover:text-paper",
                  )}
                >
                  {candidate.label}
                  {loading ? null : (
                    <span
                      className={cn(
                        "tabular ml-1.5 text-xs",
                        active ? "text-ink/65" : "text-paper-mute",
                      )}
                    >
                      {counts[candidate.id]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      {showControls && toolbar ? (
        <div className="mt-5 border-t border-paper/[0.07] pt-5">{toolbar}</div>
      ) : null}
      <div
        id="stake-panel"
        role={showControls ? "tabpanel" : undefined}
        aria-labelledby={showControls ? `stake-tab-${tab}` : undefined}
        className={showControls ? "mt-5" : undefined}
      >
        {configured ? (
          connected ? (
            loading ? (
              <div
                className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
                aria-busy="true"
                aria-label="Loading your NFTs"
              >
                {Array.from({ length: 6 }, (_, index) => (
                  <div
                    key={index}
                    className="aspect-square animate-pulse rounded-xl bg-paper/[0.05]"
                  />
                ))}
              </div>
            ) : error ? (
              <EmptyPanel
                tone="warn"
                icon={<RefreshCw className="size-5" />}
                title="We couldn't read your NFTs"
                body={`${error} Nothing was signed.`}
                action={
                  <button
                    type="button"
                    onClick={onRetry}
                    className="btn-ghost mt-6 px-5"
                  >
                    <RefreshCw className="size-3.5" />
                    Try again
                  </button>
                }
              />
            ) : visibleItems.length === 0 ? (
              <EmptyCollection
                tab={tab}
                hasAny={items.length > 0}
                onShowAvailable={() => onTabChange("available")}
              />
            ) : (
              <>
                {eligibleItems.length > 0 ? (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                    <span className="whitespace-nowrap text-paper-mute">
                      {selected.size > 0
                        ? `${selected.size} selected`
                        : readyCount > 0
                          ? `${readyCount} ready to unstake`
                          : "Tap NFTs to select them"}
                    </span>
                    <div className="ml-auto flex items-center gap-4">
                      {bulkActions.map((action, index) => (
                        <button
                          key={index}
                          type="button"
                          onClick={action.run}
                          disabled={busy}
                          className="whitespace-nowrap font-medium text-paper-dim transition hover:text-brand disabled:opacity-50"
                        >
                          {action.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
                  {visibleItems.map((item) => (
                    <NftCard
                      key={item.key}
                      item={item}
                      now={now}
                      selected={selected.has(item.key)}
                      interactive={eligible(item)}
                      disabled={
                        busy ||
                        (selectionAtLimit &&
                          !selected.has(item.key) &&
                          stakingActionFor(item) === selectedKind)
                      }
                      onToggle={() => onToggle(item)}
                    />
                  ))}
                </ul>
              </>
            )
          ) : (
            <EmptyPanel
              icon={<Wallet className="size-5" />}
              title="Connect your wallet"
              body="Connect the wallet that holds your Elyziuma to stake them. Connecting does not sign or approve anything."
              action={
                <button
                  type="button"
                  onClick={onConnect}
                  className="btn-primary mt-6 px-7"
                >
                  <Wallet className="size-4" />
                  Connect wallet
                </button>
              }
            />
          )
        ) : (
          <EmptyPanel
            icon={<LockKeyhole className="size-5" />}
            title="Staking is not live yet"
            body="Nothing can be staked until the staking contract is deployed. Check back soon."
          />
        )}
      </div>
    </section>
  );
}

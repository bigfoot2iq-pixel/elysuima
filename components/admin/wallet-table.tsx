"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { explorerAddressFor } from "@/lib/chains";
import { STAKING_CHAIN_ID } from "@/lib/config";
import { shortAddress } from "@/lib/format";
import { formatInteger } from "@/lib/staking/format";
import {
  periodLabel,
  type SnapshotWallet,
  type StakingSnapshot,
} from "@/lib/staking/snapshot";
import { cn } from "@/lib/utils";
import { MiniStat, Notice } from "./admin-ui";
import { formatUnix, txError } from "./admin-utils";
import { downloadSnapshotCsv, useStakingSnapshot } from "./snapshot-data";

const FILTERS = [
  { id: "all", label: "All wallets" },
  { id: "staking", label: "Staking" },
  { id: "not-staking", label: "Not staking" },
] as const;

type Filter = (typeof FILTERS)[number]["id"];

type Column = {
  id: string;
  label: string;
  total: number;
  value: (wallet: SnapshotWallet) => number;
  strong?: boolean;
};

export function WalletTable() {
  const router = useRouter();
  const { data, error, isFetching, refetch } = useStakingSnapshot();

  function refresh() {
    void refetch();
    // Shows the unlock screen when the owner session has ended.
    if (error) router.refresh();
  }

  return (
    <div className="section-shell pb-24 pt-8">
      <Link
        href="/admin#staking"
        className="inline-flex items-center gap-1.5 text-xs text-paper-dim transition hover:text-paper"
      >
        <ArrowLeft className="size-3.5" />
        Admin console
      </Link>

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.035em] text-paper sm:text-[28px]">
            Wallets
          </h1>
          <p className="mt-1.5 text-xs leading-5 text-paper-dim">
            {data
              ? `Snapshot of ${formatUnix(data.takenAt)} · block ${formatInteger(data.blockNumber)}`
              : "Staked and unstaked NFTs per wallet, right now."}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={refresh}
            disabled={isFetching}
            className="btn-ghost h-11 flex-1 px-5 text-xs sm:flex-none"
          >
            <RefreshCw
              className={cn("size-3.5", isFetching && "animate-spin")}
            />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => data && downloadSnapshotCsv(data)}
            disabled={!data || isFetching}
            className="btn-primary flex-1 px-5 sm:flex-none"
            style={{ height: 44, fontSize: 13 }}
          >
            <Download className="size-3.5" />
            Download CSV
          </button>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {error && !isFetching ? (
          <Notice
            tone="danger"
            title="Could not take the snapshot"
            body={
              data
                ? `${txError(error)} The table still shows the previous snapshot.`
                : txError(error)
            }
            action={
              <button
                type="button"
                onClick={refresh}
                className="btn-ghost h-9 px-4 text-[11px]"
              >
                Retry
              </button>
            }
          />
        ) : null}

        {data ? (
          <SnapshotView snapshot={data} />
        ) : isFetching ? (
          <div
            className="glass flex h-80 items-center justify-center gap-3 rounded-3xl text-xs text-paper-dim"
            role="status"
          >
            <Loader2 className="size-4 animate-spin text-brand" />
            Reading every NFT from the chain…
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SnapshotView({ snapshot }: { snapshot: StakingSnapshot }) {
  const { periods, wallets, totals, unassigned } = snapshot;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState({ id: "total", descending: true });

  const columns = useMemo<Column[]>(
    () => [
      ...periods.map((period, index) => ({
        id: `period-${period.tierId}`,
        label: `Staked ${periodLabel(period, periods)}`,
        total: period.staked,
        value: (wallet: SnapshotWallet) => wallet.stakedByPeriod[index],
      })),
      {
        id: "staked",
        label: "Total staked",
        total: totals.staked,
        value: (wallet) => wallet.staked,
        strong: true,
      },
      {
        id: "held",
        label: "Not staked",
        total: totals.held,
        value: (wallet) => wallet.held,
      },
      {
        id: "total",
        label: "Total NFTs",
        total: totals.total,
        value: (wallet) => wallet.total,
        strong: true,
      },
    ],
    [periods, totals],
  );

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    const value =
      columns.find((column) => column.id === sort.id)?.value ??
      ((wallet: SnapshotWallet) => wallet.total);

    return wallets
      .filter(
        (wallet) =>
          (filter === "all" || (filter === "staking") === wallet.staked > 0) &&
          wallet.address.toLowerCase().includes(term),
      )
      .sort((a, b) =>
        sort.descending ? value(b) - value(a) : value(a) - value(b),
      );
  }, [wallets, columns, search, filter, sort]);

  const stakingWallets = wallets.filter((wallet) => wallet.staked > 0).length;

  async function copy(address: string) {
    try {
      await navigator.clipboard.writeText(address);
      toast.success("Address copied");
    } catch {
      toast.error("Could not copy the address");
    }
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <MiniStat label="Wallets" value={formatInteger(wallets.length)} />
        <MiniStat
          label="Wallets staking"
          value={formatInteger(stakingWallets)}
        />
        <MiniStat
          label="NFTs staked"
          value={formatInteger(totals.staked)}
          tone="mint"
        />
        <MiniStat label="NFTs not staked" value={formatInteger(totals.held)} />
      </div>

      {unassigned > 0 ? (
        <Notice
          tone="warn"
          title={`${formatInteger(unassigned)} NFTs are in the staking contract without a stake`}
          body="They were sent to the contract directly, so they belong to no wallet and are not in this table or the CSV."
        />
      ) : null}

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <label className="relative block flex-1">
          <span className="sr-only">Search by wallet address</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-paper-mute" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by wallet address"
            spellCheck={false}
            className="input"
            style={{ paddingLeft: 40 }}
          />
        </label>
        <div className="flex gap-1" role="group" aria-label="Filter wallets">
          {FILTERS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={filter === option.id}
              onClick={() => setFilter(option.id)}
              className={cn(
                "h-10 rounded-full px-4 text-xs font-medium transition",
                filter === option.id
                  ? "bg-brand/15 text-brand-soft"
                  : "text-paper-dim hover:bg-paper/[0.05] hover:text-paper",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="max-h-[75vh] overflow-auto rounded-2xl border border-paper/10 bg-ink-2"
        tabIndex={0}
        role="region"
        aria-label="Wallet table"
      >
        <table className="tabular w-full border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-10 bg-ink-3 text-paper-dim">
            <tr>
              <th
                scope="col"
                className="sticky left-0 border-b border-paper/10 bg-ink-3 px-4 py-3 text-left font-medium"
              >
                Wallet
              </th>
              {columns.map((column) => {
                const sorted = sort.id === column.id;
                const Arrow = sort.descending ? ArrowDown : ArrowUp;
                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={
                      sorted
                        ? sort.descending
                          ? "descending"
                          : "ascending"
                        : undefined
                    }
                    className="border-b border-paper/10 p-0 font-medium"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setSort({
                          id: column.id,
                          descending: sorted ? !sort.descending : true,
                        })
                      }
                      className={cn(
                        "flex w-full items-center justify-end gap-1.5 whitespace-nowrap px-4 py-3 transition hover:text-paper",
                        sorted && "text-paper",
                      )}
                    >
                      <Arrow
                        aria-hidden
                        className={cn("size-3", !sorted && "invisible")}
                      />
                      {column.label}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((wallet) => (
              <tr key={wallet.address} className="hover:bg-paper/[0.04]">
                <th
                  scope="row"
                  className="sticky left-0 whitespace-nowrap border-b border-paper/[0.06] bg-ink-2 px-4 py-2 text-left font-normal"
                >
                  <span className="flex items-center gap-1">
                    <span
                      className="mr-1 font-mono text-paper"
                      title={wallet.address}
                    >
                      <span className="hidden xl:inline">{wallet.address}</span>
                      <span className="xl:hidden">
                        {shortAddress(wallet.address, 4)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void copy(wallet.address)}
                      aria-label={`Copy ${wallet.address}`}
                      className="flex size-7 items-center justify-center rounded-full text-paper-mute transition hover:bg-paper/[0.06] hover:text-paper"
                    >
                      <Copy className="size-3" />
                    </button>
                    <a
                      href={explorerAddressFor(
                        STAKING_CHAIN_ID,
                        wallet.address,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${wallet.address} in the explorer`}
                      className="flex size-7 items-center justify-center rounded-full text-paper-mute transition hover:bg-paper/[0.06] hover:text-brand"
                    >
                      <ArrowUpRight className="size-3" />
                    </a>
                  </span>
                </th>
                {columns.map((column) => {
                  const value = column.value(wallet);
                  return (
                    <td
                      key={column.id}
                      className={cn(
                        "border-b border-paper/[0.06] px-4 py-2 text-right font-mono",
                        value === 0
                          ? "text-paper-mute"
                          : column.strong
                            ? "font-semibold text-paper"
                            : "text-paper-dim",
                      )}
                    >
                      {formatInteger(value)}
                    </td>
                  );
                })}
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + 1}
                  className="px-4 py-14 text-center text-paper-dim"
                >
                  No wallet matches this search.
                </td>
              </tr>
            ) : null}
          </tbody>
          <tfoot className="sticky bottom-0 z-10 bg-ink-3">
            <tr>
              <th
                scope="row"
                className="sticky left-0 whitespace-nowrap border-t border-paper/10 bg-ink-3 px-4 py-3 text-left font-medium text-paper-dim"
              >
                All {formatInteger(wallets.length)} wallets
              </th>
              {columns.map((column) => (
                <td
                  key={column.id}
                  className="border-t border-paper/10 px-4 py-3 text-right font-mono font-semibold text-paper"
                >
                  {formatInteger(column.total)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="text-xs text-paper-dim" aria-live="polite">
        Showing {formatInteger(rows.length)} of {formatInteger(wallets.length)}{" "}
        wallets. The CSV always contains all of them.
      </p>
    </>
  );
}

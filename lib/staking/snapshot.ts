import { formatDuration } from "./format";

export type SnapshotPeriod = {
  tierId: number;
  duration: number;
  active: boolean;
  /** NFTs staked in this period across all wallets. */
  staked: number;
};

export type SnapshotWallet = {
  address: string;
  /** Staked NFTs per period, in the same order as `periods`. */
  stakedByPeriod: number[];
  staked: number;
  /** NFTs in the wallet that are not staked. */
  held: number;
  total: number;
};

/** Who holds and stakes what, with every value read at the same block. */
export type StakingSnapshot = {
  blockNumber: number;
  /** Block time, seconds. */
  takenAt: number;
  periods: SnapshotPeriod[];
  /** Sorted by total NFTs, largest first. */
  wallets: SnapshotWallet[];
  totals: { staked: number; held: number; total: number };
  /**
   * NFTs sent straight to the staking contract without staking. They belong to
   * no wallet, so they are left out of the rows and totals.
   */
  unassigned: number;
};

/** Period name, with its number added when two periods have the same length. */
export function periodLabel(period: SnapshotPeriod, periods: SnapshotPeriod[]) {
  const label = formatDuration(period.duration);
  const repeated = periods.some(
    (other) =>
      other.tierId !== period.tierId && other.duration === period.duration,
  );
  return repeated ? `${label} (#${period.tierId + 1})` : label;
}

export function snapshotToCsv({ periods, wallets }: StakingSnapshot) {
  const header = [
    "Wallet",
    ...periods.map((period) => `Staked ${periodLabel(period, periods)}`),
    "Total staked",
    "Not staked",
    "Total NFTs",
  ];
  const rows = wallets.map((wallet) => [
    wallet.address,
    ...wallet.stakedByPeriod,
    wallet.staked,
    wallet.held,
    wallet.total,
  ]);

  return [header, ...rows].map((row) => row.join(",")).join("\r\n") + "\r\n";
}

/** e.g. `elyziuma-wallets-2026-12-10-1621utc-block-21772325.csv` */
export function snapshotFileName({ takenAt, blockNumber }: StakingSnapshot) {
  const iso = new Date(takenAt * 1_000).toISOString();
  const time = iso.slice(11, 16).replace(":", "");
  return `elyziuma-wallets-${iso.slice(0, 10)}-${time}utc-block-${blockNumber}.csv`;
}

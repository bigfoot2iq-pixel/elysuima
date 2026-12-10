export type StakingTier = {
  id: number;
  duration: number;
  active: boolean;
};

export type Stake = {
  tokenId: bigint;
  unlockAt: number;
  tierId: number;
};

export type NftStatus = "ready" | "available" | "locked";
export type StakingTab = "all" | "available" | "staked";
export type StakingSelectionKind = "stake" | "unstake";
export type StakingTransactionAction =
  | "approve"
  | "revoke"
  | "stake"
  | "unstake";

export type StakingItem = {
  tokenId: bigint;
  key: string;
} & (
  | { status: "available"; stake?: undefined }
  | { status: "ready" | "locked"; stake: Stake }
);

export type StakingHoldings = {
  tokenIds: string[];
  message?: string;
};

const STATUS_ORDER: Record<NftStatus, number> = {
  ready: 0,
  available: 1,
  locked: 2,
};

export function stakingActionFor(item: StakingItem): StakingSelectionKind {
  return item.status === "available" ? "stake" : "unstake";
}

export function buildStakingItems(
  available: bigint[],
  stakes: Stake[],
  now: number,
): StakingItem[] {
  return [
    ...available.map(
      (tokenId): StakingItem => ({
        tokenId,
        key: tokenId.toString(),
        status: "available",
      }),
    ),
    ...stakes.map(
      (stake): StakingItem => ({
        tokenId: stake.tokenId,
        key: stake.tokenId.toString(),
        status: now > 0 && now >= stake.unlockAt + 3 ? "ready" : "locked",
        stake,
      }),
    ),
  ].sort((a, b) => {
    if (a.status !== b.status) {
      return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    }
    if (a.status === "locked" && a.stake && b.stake) {
      return a.stake.unlockAt - b.stake.unlockAt;
    }
    return a.tokenId < b.tokenId ? -1 : Number(a.tokenId > b.tokenId);
  });
}

export function selectStakingBatch(
  items: StakingItem[],
  selected: Set<string>,
  isEligible: (item: StakingItem) => boolean,
  limit: number,
): { kind: StakingSelectionKind | null; items: StakingItem[] } {
  const eligibleSelection = items.filter(
    (item) => selected.has(item.key) && isEligible(item),
  );
  if (eligibleSelection.length === 0) return { kind: null, items: [] };

  const firstItem = eligibleSelection[0];
  const kind = stakingActionFor(firstItem);
  return {
    kind,
    items: eligibleSelection
      .filter((item) => stakingActionFor(item) === kind)
      .slice(0, limit),
  };
}

export function toggleStakingSelection(
  selected: Set<string>,
  currentKind: StakingSelectionKind | null,
  item: StakingItem,
  limit: number,
) {
  if (currentKind !== null && stakingActionFor(item) !== currentKind) {
    return new Set([item.key]);
  }

  const next = new Set(selected);
  if (next.has(item.key)) {
    next.delete(item.key);
  } else if (next.size < limit) {
    next.add(item.key);
  }
  return next;
}

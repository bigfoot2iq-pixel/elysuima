import type { StakingTier } from "./model";

function pluralize(value: number, unit: string) {
  return `${value} ${unit}${value === 1 ? "" : "s"}`;
}

export function formatCountdownParts(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const secs = total % 60;
  const pad = (value: number) => String(value).padStart(2, "0");

  if (days > 0) {
    return [
      { value: String(days), unit: "d" },
      { value: pad(hours), unit: "h" },
      { value: pad(minutes), unit: "m" },
      { value: pad(secs), unit: "s" },
    ];
  }
  if (hours > 0) {
    return [
      { value: String(hours), unit: "h" },
      { value: pad(minutes), unit: "m" },
      { value: pad(secs), unit: "s" },
    ];
  }
  if (minutes > 0) {
    return [
      { value: String(minutes), unit: "m" },
      { value: pad(secs), unit: "s" },
    ];
  }
  return [{ value: String(secs), unit: "s" }];
}

export function defaultTierId(tiers: StakingTier[]) {
  const active = tiers.filter((tier) => tier.active);
  if (active.length === 0) return undefined;
  return active[Math.floor((active.length - 1) / 2)].id;
}

export function formatInteger(value: bigint | number | undefined) {
  return value === undefined
    ? "—"
    : new Intl.NumberFormat("en-US").format(value);
}

export function formatDuration(seconds: number) {
  if (seconds >= 86_400 && seconds % 86_400 === 0) {
    return pluralize(seconds / 86_400, "day");
  }
  if (seconds >= 3_600 && seconds % 3_600 === 0) {
    return pluralize(seconds / 3_600, "hour");
  }
  if (seconds >= 60 && seconds % 60 === 0) {
    return pluralize(seconds / 60, "minute");
  }
  if (seconds >= 86_400) return `${(seconds / 86_400).toFixed(1)} days`;
  if (seconds >= 3_600) return `${(seconds / 3_600).toFixed(1)} hours`;
  return pluralize(Math.round(seconds), "second");
}

export function formatUnlockTime(timestampSeconds: number) {
  return new Date(timestampSeconds * 1_000).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

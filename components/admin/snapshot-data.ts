"use client";

import { useQuery } from "@tanstack/react-query";
import {
  snapshotFileName,
  snapshotToCsv,
  type StakingSnapshot,
} from "@/lib/staking/snapshot";
import { responseError } from "./admin-utils";

export async function fetchStakingSnapshot(): Promise<StakingSnapshot> {
  const response = await fetch("/api/admin/staking/snapshot", {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(await responseError(response));
  return (await response.json()) as StakingSnapshot;
}

/** A snapshot stays as taken until the admin refreshes it. */
export function useStakingSnapshot() {
  return useQuery({
    queryKey: ["admin-staking-snapshot"],
    queryFn: fetchStakingSnapshot,
    staleTime: Infinity,
    gcTime: 0,
  });
}

export function downloadSnapshotCsv(snapshot: StakingSnapshot) {
  const url = URL.createObjectURL(
    new Blob([snapshotToCsv(snapshot)], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = snapshotFileName(snapshot);
  document.body.append(link);
  link.click();
  link.remove();
  // Revoking right away can cancel the download in some browsers.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

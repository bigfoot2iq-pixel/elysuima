"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Loader2, Table2 } from "lucide-react";
import { toast } from "sonner";
import { formatInteger } from "@/lib/staking/format";
import { CardHeading, Panel } from "./admin-ui";
import { txError } from "./admin-utils";
import { downloadSnapshotCsv, fetchStakingSnapshot } from "./snapshot-data";

export function WalletSnapshotPanel() {
  const [downloading, setDownloading] = useState(false);

  async function download() {
    setDownloading(true);
    try {
      const snapshot = await fetchStakingSnapshot();
      downloadSnapshotCsv(snapshot);
      toast.success("Snapshot downloaded", {
        description: `${formatInteger(snapshot.wallets.length)} wallets at block ${formatInteger(snapshot.blockNumber)}.`,
      });
    } catch (error) {
      toast.error("Could not take the snapshot", {
        description: txError(error),
      });
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Panel>
      <CardHeading
        icon={Table2}
        title="Wallet snapshot"
        description="Every wallet's staked NFTs per period, and the NFTs it holds without staking, as they are right now."
      />
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Link href="/admin/wallets" className="btn-ghost h-11 text-xs">
          <Table2 className="size-3.5" />
          Open the wallet table
        </Link>
        <button
          type="button"
          onClick={() => void download()}
          disabled={downloading}
          className="btn-ghost h-11 text-xs"
        >
          {downloading ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Download className="size-3.5" />
          )}
          {downloading ? "Reading the chain…" : "Download CSV"}
        </button>
      </div>
    </Panel>
  );
}

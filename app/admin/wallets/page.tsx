import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { AdminAccessGate } from "@/components/admin/admin-access-gate";
import { WalletTable } from "@/components/admin/wallet-table";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import {
  getAdminOwnerAddress,
  readAdminSession,
} from "@/lib/server/admin-session";

export const metadata: Metadata = {
  title: "Wallets",
  description: "Staked and unstaked Elyziuma NFTs per wallet.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function WalletsAdminPage() {
  return (
    <div className="relative flex min-h-full flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Suspense
          fallback={
            <p className="section-shell py-24 text-xs text-paper-dim">
              Checking owner access…
            </p>
          }
        >
          <WalletsAccess />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

/** Same server-side owner check as `/admin`. */
async function WalletsAccess() {
  await connection();

  const session = await readAdminSession();
  if (!session) {
    return <AdminAccessGate ownerAddress={getAdminOwnerAddress()} />;
  }

  return <WalletTable />;
}

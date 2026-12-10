import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { LINKS } from "@/lib/config";

export const metadata: Metadata = {
  title: "Raffles — Coming Soon",
  description:
    "Elyziuma raffles are coming soon. Follow Elyziuma on X for the announcement.",
  keywords: [
    "Elyziuma raffles",
    "NFT raffle",
    "Elysium NFT",
    "win an NFT",
    "ELYZ raffle",
  ],
  openGraph: {
    title: "Elyziuma Raffles — Coming Soon",
    description:
      "Elyziuma raffles are coming soon. Follow Elyziuma on X for the announcement.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Elyziuma Raffles — Coming Soon",
    description:
      "Elyziuma raffles are coming soon. Follow Elyziuma on X for the announcement.",
  },
  robots: { index: false, follow: false },
};

export default function RafflesPage() {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex flex-1 flex-col">
        <ComingSoon
          id="raffles-coming-soon-title"
          title="Raffles"
          description="Raffles are being rebuilt. Each draw awards one NFT to one winner, and the first one will be announced on X."
          secondary={{ label: "Explore the collection", href: LINKS.kalos }}
        />
      </main>
      <SiteFooter compact />
    </div>
  );
}

import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Claim ELYZ — Coming Soon",
  description:
    "The ELYZ token claim is coming soon. Follow Elyziuma on X for the announcement.",
  keywords: ["ELYZ", "ELYZ claim", "ELYZ token", "Elyziuma", "Elysium"],
  openGraph: {
    title: "Claim ELYZ — Coming Soon",
    description:
      "The ELYZ token claim is coming soon. Follow Elyziuma on X for the announcement.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Claim ELYZ — Coming Soon",
    description:
      "The ELYZ token claim is coming soon. Follow Elyziuma on X for the announcement.",
  },
  robots: { index: false, follow: false },
};

export default function ClaimPage() {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex flex-1 flex-col">
        <ComingSoon
          id="claim-coming-soon-title"
          title="Claim ELYZ"
          description="The ELYZ token claim isn't open yet. Follow Elyziuma on X and you'll hear the moment it goes live."
        />
      </main>
      <SiteFooter compact />
    </div>
  );
}

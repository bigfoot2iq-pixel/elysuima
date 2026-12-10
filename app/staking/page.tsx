import type { Metadata } from "next";
import { StakingApp } from "@/components/staking/staking-app";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

const FAQS = [
  {
    question: "How does staking work?",
    answer:
      "Pick a period, select your NFTs and stake them. They are locked in the staking contract until the period ends, then you unstake and the same NFTs come back to your wallet. The unlock time is saved with your stake the moment you stake, so a later change to the periods by the team does not affect it.",
  },
  {
    question: "Are my NFTs safe while staked?",
    answer:
      "Staked NFTs are held by the staking contract, not by the team. Only the wallet that staked an NFT can unstake it, and it returns to that wallet. The team can change the periods for new stakes and pause new stakes. It can also switch on an emergency exit: that lets you leave early, and while it is on the owner can return a staked NFT to a wallet it chooses, including a replacement wallet. The one-time approval only lets the contract move NFTs you choose to stake, and you can revoke it at any time.",
  },
  {
    question: "Can I unstake early?",
    answer:
      "No. A stake is locked until its period ends. The only exception is an emergency exit, which the team can switch on if something goes wrong. It lets locked NFTs leave right away, and lets the owner send a staked NFT to a chosen wallet instead of the original staker.",
  },
  {
    question: "Do I pay any fees?",
    answer:
      "Staking has no protocol fee. You only pay network gas in HYPE for the approval, the stake and the unstake.",
  },
];

export const metadata: Metadata = {
  title: "Staking",
  description:
    "Stake your Elyziuma NFTs for 1, 15 or 30 days. Your NFTs stay in a contract only you can unstake from.",
  keywords: [
    "Elyziuma staking",
    "stake NFT",
    "Elysium NFT staking",
    "ELYZ",
  ],
  openGraph: {
    title: "Stake your Elyziuma",
    description:
      "Lock your Elyziuma NFTs for a period you choose and take them back when it ends.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Stake your Elyziuma",
    description:
      "Lock your Elyziuma NFTs for a period you choose and take them back when it ends.",
  },
};

function StakingContent() {
  return (
    <>
      <StakingApp />
      <section
        id="faq"
        className="section-shell scroll-mt-28 pb-16 sm:pb-20"
        aria-labelledby="staking-faq-heading"
      >
        <div className="mx-auto max-w-4xl border-t border-paper/[0.07] pt-10">
          <h2
            id="staking-faq-heading"
            className="text-xl font-semibold tracking-[-0.03em] text-paper"
          >
            Before you stake
          </h2>
          <div className="mt-4">
            {FAQS.map((faq) => (
              <details
                key={faq.question}
                className="group border-b border-paper/[0.07]"
              >
                <summary className="flex cursor-pointer items-center justify-between gap-6 py-4 text-[15px] font-medium text-paper transition hover:text-brand">
                  {faq.question}
                  <span className="accordion-plus flex size-6 shrink-0 items-center justify-center text-paper-mute transition-transform duration-300 group-hover:text-brand">
                    <svg
                      viewBox="0 0 12 12"
                      className="size-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      aria-hidden="true"
                    >
                      <path d="M6 2v8M2 6h8" strokeLinecap="round" />
                    </svg>
                  </span>
                </summary>
                <p className="max-w-2xl pb-5 text-sm leading-7 text-paper-dim">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export default function StakingPage() {
  return (
    <div className="relative flex min-h-full flex-col">
      <SiteHeader />
      <main className="flex-1">
        <StakingContent />
      </main>
      <SiteFooter />
    </div>
  );
}

import { ArrowRight, ArrowUpRight } from "lucide-react";
import { LINKS } from "@/lib/config";

type ComingSoonProps = {
  id: string;
  title: string;
  description: string;
  secondary?: {
    label: string;
    href: string;
  };
};

export function ComingSoon({
  id,
  title,
  description,
  secondary,
}: ComingSoonProps) {
  return (
    <section
      aria-labelledby={id}
      className="section-shell flex flex-1 flex-col items-center justify-center py-20 text-center sm:py-28"
    >
      <div className="animate-rise flex max-w-[34rem] flex-col items-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-paper/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-paper-dim">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-brand" />
          Coming soon
        </span>
        <h1
          id={id}
          className="mt-6 text-balance font-display text-4xl font-semibold tracking-[-0.03em] text-paper sm:text-5xl"
        >
          {title}
        </h1>
        <p className="mt-4 text-pretty text-[15px] leading-7 text-paper-dim">
          {description}
        </p>
        <div className="mt-9 flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center">
          <a
            href={LINKS.x}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-paper px-5 text-sm font-semibold text-ink transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Follow on X
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </a>
          {secondary ? (
            <a
              href={secondary.href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-paper/15 px-5 text-sm font-medium text-paper-dim transition-colors hover:border-paper/30 hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {secondary.label}
              <ArrowRight aria-hidden="true" className="size-4" />
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}

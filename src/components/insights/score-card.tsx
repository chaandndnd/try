import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ScoreRing } from "./score-ring";

// The Food Rescue Score tile on the Dashboard: the ring, a one-line version
// of the formula, and a link to the full breakdown on the Eco Points page.
// The score is an estimate and is labelled as one.

export function ScoreCard({ score }: { score: number | null }) {
  return (
    <div className="surface flex items-center gap-5 bg-sage p-5 sm:gap-6">
      <ScoreRing score={score} trackClassName="stroke-white/75" />
      <div className="min-w-0">
        <p className="text-sm font-medium text-forest">Food Rescue Score</p>
        {score === null ? (
          <>
            <p className="mt-1.5 font-heading text-xl leading-snug">Not enough activity yet</p>
            <p className="mt-1.5 text-xs leading-relaxed text-forest/80">
              Record what you eat or throw away and your score appears here.
            </p>
          </>
        ) : (
          <p className="mt-1.5 text-xs leading-relaxed text-forest/80">
            An estimate from your last 30 days: how much you ate in time (50%), how often you rescued food close to
            its date (30%) and whether waste is falling (20%).
          </p>
        )}
        <Link
          href="/eco#rescue-score"
          className="mt-2.5 inline-flex items-center gap-1 rounded-full text-xs font-semibold text-forest underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          How it is worked out
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

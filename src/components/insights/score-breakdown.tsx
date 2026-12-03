import { cn } from "@/lib/utils";
import type { RescueScore, ScorePart, ScorePartKey } from "@/server/insights/score";
import { ScoreRing } from "./score-ring";

// The Food Rescue Score in full, for the Eco Points page: the ring, the three
// parts with the numbers behind each one, and the formula in plain words.
// The formula itself lives in src/server/insights/score.ts.

const FORMULAS: Record<ScorePartKey, string> = {
  EATEN_IN_TIME: "eaten in time ÷ (eaten in time + wasted)",
  RESCUES: "rescues ÷ (rescues + lost to expiry or spoiling)",
  WASTE_TREND: "50 + 50 × (waste before − waste now) ÷ waste before, kept between 0 and 100",
};

function PartRow({ part }: { part: ScorePart }) {
  const measured = part.value !== null;
  return (
    <li className="rounded-2xl border border-border p-4" data-testid={`score-part-${part.key}`}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">
          {part.label} <span className="font-normal text-muted-foreground">· weight {part.weight}</span>
        </p>
        <p className="font-heading text-2xl leading-none tabular-nums">
          {measured ? part.value : "–"}
          <span className="ml-1 font-sans text-xs text-muted-foreground">{measured ? "/ 100" : "left out"}</span>
        </p>
      </div>
      {/* The bar repeats the number above it; the number is the real signal. */}
      <div className="mt-3 h-2 rounded-full bg-muted" aria-hidden="true">
        <div className={cn("h-full rounded-full bg-forest", !measured && "hidden")} style={{ width: `${part.value ?? 0}%` }} />
      </div>
      <p className="mt-3 text-sm">{part.detail}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {FORMULAS[part.key]}
        {measured ? `. Counts for ${part.appliedWeight}% of your score.` : ". Nothing to measure yet, so this part is left out."}
      </p>
    </li>
  );
}

export function ScoreBreakdown({ result }: { result: RescueScore }) {
  return (
    <div>
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-7">
        <ScoreRing score={result.score} className="size-36" />
        <div className="min-w-0 text-center sm:text-left">
          <p className="font-heading text-2xl leading-snug">
            {result.score === null ? "Not enough activity yet" : `${result.score} out of 100`}
          </p>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
            {result.score === null
              ? "Record what you eat or throw away and your score appears here. It needs at least one eaten or wasted record from the last 30 days."
              : "An estimate of how well food is being used up, worked out from your own records of the last 30 days. It is a guide, not a measurement."}
          </p>
        </div>
      </div>

      <ul className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {result.parts.map((part) => (
          <PartRow key={part.key} part={part} />
        ))}
      </ul>

      <div className="mt-5 rounded-2xl bg-paper p-4 text-sm leading-relaxed">
        <p className="font-semibold">How it is worked out</p>
        <p className="mt-1.5 text-muted-foreground">
          Each part is a value from 0 to 100. Your score is their weighted average: eaten in time counts 50, rescues 30
          and the waste trend 20. Amounts are measured in items&rsquo; worth (half a pack is 0.5 of an item), so litres,
          grams and pieces can be added up. A rescue is food eaten with 0 to 2 days left before its expiry date. A part
          with nothing to measure is left out and the other weights are scaled up to fill the gap.
        </p>
      </div>
    </div>
  );
}

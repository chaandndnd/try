import { cn } from "@/lib/utils";

// The round gauge for the Food Rescue Score: a ring that is filled in
// proportion to the score (0 to 100), with the number in the middle.
// With no score yet it shows an empty ring and a dash.

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ScoreRing({
  score,
  className,
  trackClassName = "stroke-sage",
}: {
  score: number | null;
  className?: string;
  trackClassName?: string; // colour of the unfilled part; pick one that shows on the card behind it
}) {
  const filled = score === null ? 0 : (CIRCUMFERENCE * score) / 100;
  return (
    <div
      className={cn("relative size-28 shrink-0", className)}
      role="img"
      aria-label={score === null ? "Food Rescue Score: not enough activity yet" : `Food Rescue Score: ${score} out of 100`}
    >
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={RADIUS} fill="none" strokeWidth="9" className={trackClassName} />
        {score !== null && score > 0 ? (
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${filled} ${CIRCUMFERENCE}`}
            className="stroke-forest"
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="font-heading text-3xl leading-none font-medium tabular-nums" data-testid="rescue-score-value">
          {score ?? "–"}
        </span>
        <span className="mt-1 text-[0.7rem] text-muted-foreground">{score === null ? "no score yet" : "out of 100"}</span>
      </div>
    </div>
  );
}

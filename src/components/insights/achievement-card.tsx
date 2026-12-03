import { Check, Leaf, LifeBuoy, Lock, Shield, ShoppingBasket, Sparkles, Trophy, type LucideIcon } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AchievementView } from "@/server/insights/achievements";
import { localDay } from "@/server/insights/periods";

// One achievement on the Eco Points page: its icon, what it is for, how to
// earn it, the progress so far, and the date it was unlocked.
// Locked and unlocked are told apart by words and an icon, not only colour.

// The catalogue stores the icon by name (prisma/data/achievements.ts).
const ICONS: Record<string, LucideIcon> = { LifeBuoy, Shield, ShoppingBasket, Sparkles, Leaf };

export function AchievementCard({ achievement }: { achievement: AchievementView }) {
  const Icon = ICONS[achievement.icon] ?? Trophy;
  const unlocked = achievement.unlockedAt !== null;
  const percent = Math.round((100 * achievement.progress) / achievement.target);
  return (
    <li
      className={cn("surface flex h-full flex-col p-5", unlocked ? "bg-card" : "bg-paper")}
      data-testid={`achievement-${achievement.code}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-full",
            unlocked ? "bg-forest text-cream" : "bg-muted text-muted-foreground",
          )}
        >
          <Icon className="size-5.5" aria-hidden="true" />
        </span>
        <span
          className={cn(
            "inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-semibold",
            unlocked ? "bg-sage text-forest" : "bg-muted text-muted-foreground",
          )}
        >
          {unlocked ? <Check className="size-3" aria-hidden="true" /> : <Lock className="size-3" aria-hidden="true" />}
          {unlocked ? "Unlocked" : "Locked"}
        </span>
      </div>

      <h3 className="mt-4 text-lg leading-snug">{achievement.title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{achievement.description}</p>

      <div className="mt-4">
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-medium">Progress</span>
          <span className="tabular-nums text-muted-foreground">
            {achievement.progress} of {achievement.target}
          </span>
        </div>
        <div
          className="mt-1.5 h-2 rounded-full bg-muted"
          role="progressbar"
          aria-label={`${achievement.title} progress`}
          aria-valuemin={0}
          aria-valuemax={achievement.target}
          aria-valuenow={achievement.progress}
        >
          <div className="h-full rounded-full bg-forest" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <dl className="mt-4 space-y-2 text-xs leading-relaxed">
        <div>
          <dt className="font-semibold">How to earn it</dt>
          <dd className="text-muted-foreground">{achievement.howToEarn}</dd>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-muted-foreground">
          <span>{achievement.bonusPoints > 0 ? `Bonus: +${achievement.bonusPoints} points` : "No extra bonus: the week itself pays +50"}</span>
        </div>
      </dl>

      <p className="mt-auto pt-4 text-xs font-medium">
        {achievement.unlockedAt ? `Unlocked on ${formatDate(localDay(new Date(achievement.unlockedAt)))}` : "Not unlocked yet"}
      </p>
    </li>
  );
}

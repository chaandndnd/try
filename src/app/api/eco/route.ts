import { apiRoute } from "@/lib/api";
import { getAchievements } from "@/server/insights/achievements";
import { getPointsSummary } from "@/server/insights/points";
import { refreshRewards } from "@/server/insights/rewards";
import { getMoneySaved } from "@/server/insights/savings";
import { getRescueScore } from "@/server/insights/score";

// GET /api/eco
// Everything the Eco Points page shows, for the signed-in user:
// -> 200 { points: { total, count, history[] }, achievements[5],
//          score: { score, parts[3] }, moneySaved: { totalInr, thisMonthInr, records, monthly[6] } }
// Like the page, it first pays any zero-waste week or achievement that has
// become due, so the totals are up to date.
export const GET = apiRoute(async ({ user }) => {
  await refreshRewards(user.id);
  const [points, achievements, score, moneySaved] = await Promise.all([
    getPointsSummary(user.id),
    getAchievements(user.id),
    getRescueScore(user.id),
    getMoneySaved(user.id),
  ]);
  return { points, achievements, score, moneySaved };
});

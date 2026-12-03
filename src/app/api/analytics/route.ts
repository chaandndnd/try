import { apiRoute } from "@/lib/api";
import { getAnalytics } from "@/server/insights/charts";

// GET /api/analytics
// The data behind the seven Analytics charts, for the signed-in user:
// -> 200 { consumptionTrend, wasteTrend, wastedCategories, expiryTrend,
//          moneySaved, pointsEarned, wasteReduction }
// Each chart is { data: [...], hasData: boolean }.
export const GET = apiRoute(async ({ user }) => getAnalytics(user.id));

// The achievements catalogue, loaded into the Achievement table by the seed.
// Insights owns this file (targets, wording and bonus points).

export type AchievementSeed = {
  code: string;
  title: string;
  description: string;
  howToEarn: string;
  target: number;
  bonusPoints: number;
  icon: string; // lucide-react icon name
};

export const ACHIEVEMENTS: AchievementSeed[] = [
  {
    code: "FIRST_FOOD_RESCUE",
    title: "First Food Rescue",
    description: "You used something up just before its expiry date.",
    howToEarn: "Record eating an item while it is marked Urgent (0 to 2 days left).",
    target: 1,
    bonusPoints: 20,
    icon: "LifeBuoy",
  },
  {
    code: "WASTE_WARRIOR",
    title: "Waste Warrior",
    description: "Eating what you buy has become a habit.",
    howToEarn: "Record 15 times that you ate food before its expiry date.",
    target: 15,
    bonusPoints: 50,
    icon: "Shield",
  },
  {
    code: "SMART_SHOPPER",
    title: "Smart Shopper",
    description: "You shop from a list and skip what you already have.",
    howToEarn: "Mark 10 shopping-list items as purchased that were not already in stock.",
    target: 10,
    bonusPoints: 30,
    icon: "ShoppingBasket",
  },
  {
    code: "FRESHNESS_CHAMPION",
    title: "Freshness Champion",
    description: "You finish what you start.",
    howToEarn: "Finish 10 items completely with none of them wasted.",
    target: 10,
    bonusPoints: 40,
    icon: "Sparkles",
  },
  {
    code: "ZERO_WASTE_WEEK",
    title: "Zero Waste Week",
    description: "A whole week with nothing thrown away.",
    howToEarn: "Complete a Monday-to-Sunday week with at least 3 meals recorded and no waste.",
    target: 1,
    bonusPoints: 0,
    icon: "Leaf",
  },
];

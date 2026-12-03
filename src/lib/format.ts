// Display formatting shared by server and client components.

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** 1250.5 -> "₹1,251" */
export function formatInr(amount: number): string {
  return inr.format(Math.round(amount));
}

/** Trim floating-point noise: 0.30000000000000004 -> "0.3", 2 -> "2". */
export function formatQuantity(quantity: number): string {
  return String(Math.round(quantity * 100) / 100);
}

/** "1.5 L", "6 pcs" */
export function formatAmount(quantity: number, unit: string): string {
  return `${formatQuantity(quantity)} ${unit}`;
}

/** Round to 2 decimal places for storing quantities and money. */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

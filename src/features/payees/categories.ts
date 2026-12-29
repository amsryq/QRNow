export const PAYEE_CATEGORIES = ["Personal", "Business"] as const;
export type PayeeCategory = (typeof PAYEE_CATEGORIES)[number];

export function suggestedPayeeCategory(category?: string): PayeeCategory {
  return category && category !== "0000" ? "Business" : "Personal";
}

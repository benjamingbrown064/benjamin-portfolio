// The budget question on /contact (site/v14/pages/contact.html, the buttons' data-opt-gbp and data-opt-usd). A new
// project and the discovery ask it, with the same bands; the other request types do not. The words here must match the
// page, which sends the band in the visitor's currency as `budget` and the currency as `currency` (GBP or USD).
// No imports, so the tests can load it on its own.

export const BUDGET_BANDS: Record<"GBP" | "USD", string[]> = {
  GBP: ["Under £8k", "£8k to £20k", "£20k to £40k", "£40k to £80k", "£80k+"],
  USD: ["Under $10k", "$10k to $25k", "$25k to $50k", "$50k to $100k", "$100k+"],
};

/** The request types that ask for a budget. */
export const BUDGET_TYPES = ["project", "discovery"];

/** Checks the budget among a request's other answers, in place: a known band in its currency on a project or a
 *  discovery; dropped (with its currency) on any other type or when there is none. Returns an error to show, or null. */
export function checkBudget(type: string, data: Record<string, string>): string | null {
  if (!data.budget || !BUDGET_TYPES.includes(type)) {
    delete data.budget;
    delete data.currency;
    return null;
  }
  const currency = (data.currency ?? "").toUpperCase();
  if ((currency !== "GBP" && currency !== "USD") || !BUDGET_BANDS[currency].includes(data.budget)) {
    return "Please pick one of the budget options.";
  }
  data.currency = currency;
  return null;
}

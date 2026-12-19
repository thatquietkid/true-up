const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const moment = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** "2026-12-20" to "20 Dec". */
export const shortDate = (iso: string) => day.format(new Date(`${iso}T00:00:00Z`));
/** A timestamp in India's time. */
export const when = (iso: string) => moment.format(new Date(iso));
export const rupees = (amount: number) => money.format(amount);

export function due(daysLeft: number): string {
  if (daysLeft < 0) return daysLeft === -1 ? "1 day late" : `${-daysLeft} days late`;
  if (daysLeft === 0) return "Due today";
  return daysLeft === 1 ? "Due tomorrow" : `${daysLeft} days left`;
}

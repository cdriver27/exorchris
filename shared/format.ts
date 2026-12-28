export function formatRating(rating: number): string {
  const rounded = Math.round(rating * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatWatch(day: number, year: number): string {
  return `Oct ${day}, ${year}`;
}

export function formatRuntime(minutes: number | null): string | null {
  if (minutes == null) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours <= 0) return `${rest}m`;
  if (rest === 0) return `${hours}h`;
  return `${hours}h ${rest}m`;
}

export function titleSortKey(title: string): string {
  return title.toLowerCase().replace(/^(the|a|an)\s+/, "");
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export function formatOffSeasonDate(watchedDate: string): string {
  const match = /^(d{4})-(d{2})-(d{2})$/.exec(watchedDate.trim());
  if (!match) return watchedDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const month = SHORT_MONTHS[monthIdx];
  if (!month || !Number.isInteger(day) || day < 1 || day > 31) return watchedDate;
  return `${month} ${day}, ${year}`;
}

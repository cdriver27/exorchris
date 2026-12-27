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

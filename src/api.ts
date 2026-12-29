import type {
  AboutCopy,
  AnalyticsEventInput,
  AnalyticsRange,
  AnalyticsReport,
  Award,
  AwardInput,
  LineupInput,
  LineupItem,
  Movie,
  MovieInput,
  PosterMatch,
  PromoteSuggestionResult,
  Suggestion,
  SuggestionInput,
} from "../shared/types";

async function parse<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(data.error || "The ledger could not be reached.");
  return data as T;
}

export async function fetchMovies(): Promise<Movie[]> {
  const response = await fetch("/api/movies");
  const data = await parse<{ movies: Movie[] }>(response);
  return data.movies;
}

export async function createMovie(input: MovieInput): Promise<Movie> {
  const response = await fetch("/api/movies", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await parse<{ movie: Movie }>(response);
  return data.movie;
}

export async function updateMovie(id: number, input: MovieInput): Promise<Movie> {
  const response = await fetch(`/api/movies/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await parse<{ movie: Movie }>(response);
  return data.movie;
}

export async function deleteMovie(id: number): Promise<void> {
  const response = await fetch(`/api/movies/${id}`, { method: "DELETE" });
  await parse<{ ok: boolean }>(response);
}

export async function fetchAbout(): Promise<AboutCopy> {
  const response = await fetch("/api/about");
  const data = await parse<{ about: AboutCopy }>(response);
  return data.about;
}

export async function saveAbout(body: string): Promise<AboutCopy> {
  const response = await fetch("/api/about", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ body }),
  });
  const data = await parse<{ about: AboutCopy }>(response);
  return data.about;
}

export async function lookupPoster(title: string): Promise<{ best: PosterMatch | null; alternatives: PosterMatch[] }> {
  const response = await fetch("/api/lookup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title }),
  });
  return parse(response);
}

export type PosterRefreshResult = {
  total: number;
  processed: number;
  nextOffset: number | null;
  updated: number;
  skippedCustom: number;
  unchanged: number;
};

export async function refreshTmdbPostersBatch(params: {
  target: "movies" | "lineup";
  offset: number;
  limit?: number;
}): Promise<PosterRefreshResult> {
  const response = await fetch("/api/posters/refresh-tmdb", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...params, limit: params.limit ?? 8 }),
  });
  return parse<PosterRefreshResult>(response);
}

export async function fetchSession(): Promise<{ unlocked: boolean; configured: boolean }> {
  const response = await fetch("/api/admin/session");
  return parse(response);
}

export async function unlockAdmin(passcode: string): Promise<void> {
  const response = await fetch("/api/admin/unlock", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ passcode }),
  });
  await parse(response);
}

export async function lockAdmin(): Promise<void> {
  const response = await fetch("/api/admin/lock", { method: "POST" });
  await parse(response);
}

export async function submitSuggestion(input: SuggestionInput): Promise<Suggestion> {
  const response = await fetch("/api/suggestions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await parse<{ suggestion: Suggestion }>(response);
  return data.suggestion;
}

export async function fetchSuggestions(): Promise<Suggestion[]> {
  const response = await fetch("/api/suggestions");
  const data = await parse<{ suggestions: Suggestion[] }>(response);
  return data.suggestions;
}

export async function deleteSuggestion(id: number): Promise<void> {
  const response = await fetch(`/api/suggestions/${id}`, { method: "DELETE" });
  await parse<{ ok: boolean }>(response);
}

export async function fetchAwards(): Promise<Award[]> {
  const response = await fetch("/api/awards");
  const data = await parse<{ awards: Award[] }>(response);
  return data.awards;
}

export async function saveAward(input: AwardInput): Promise<Award> {
  const response = await fetch("/api/awards", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await parse<{ award: Award }>(response);
  return data.award;
}

export async function deleteAward(id: number): Promise<void> {
  const response = await fetch(`/api/awards/${id}`, { method: "DELETE" });
  await parse<{ ok: boolean }>(response);
}

export async function uploadPoster(dataUrl: string): Promise<string> {
  const response = await fetch("/api/posters", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ dataUrl }),
  });
  const data = await parse<{ url: string }>(response);
  return data.url;
}

export function trackEvent(input: AnalyticsEventInput): void {
  void fetch("/api/track", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    keepalive: true,
  }).catch(() => {});
}

export async function fetchAnalytics(range: AnalyticsRange): Promise<AnalyticsReport> {
  const response = await fetch(`/api/analytics?range=${encodeURIComponent(range)}`);
  return parse<AnalyticsReport>(response);
}

export async function dismissSuggestion(id: number): Promise<void> {
  const response = await fetch(`/api/suggestions/${id}/dismiss`, { method: "POST" });
  await parse<{ ok: boolean }>(response);
}

export async function promoteSuggestion(id: number): Promise<PromoteSuggestionResult> {
  const response = await fetch(`/api/suggestions/${id}/promote`, { method: "POST" });
  return parse<PromoteSuggestionResult>(response);
}

export async function fetchLineup(): Promise<LineupItem[]> {
  const response = await fetch("/api/lineup");
  const data = await parse<{ items: LineupItem[] }>(response);
  return data.items;
}

export async function createLineupItem(input: LineupInput): Promise<LineupItem> {
  const response = await fetch("/api/lineup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await parse<{ item: LineupItem }>(response);
  return data.item;
}

export async function updateLineupItem(id: number, input: LineupInput): Promise<LineupItem> {
  const response = await fetch(`/api/lineup/${id}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await parse<{ item: LineupItem }>(response);
  return data.item;
}

export async function deleteLineupItem(id: number): Promise<void> {
  const response = await fetch(`/api/lineup/${id}`, { method: "DELETE" });
  await parse<{ ok: boolean }>(response);
}

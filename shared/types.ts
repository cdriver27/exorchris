export type Movie = {
  id: number;
  title: string;
  rating: number;
  octoberDay: number;
  watchYear: number;
  rank: number;
  runtimeMinutes: number | null;
  posterUrl: string | null;
  description: string;
};

export type MovieInput = {
  title: string;
  rating: number;
  octoberDay: number;
  watchYear: number;
  rank: number;
  runtimeMinutes: number | null;
  posterUrl: string | null;
  description: string;
};

export type AboutCopy = {
  body: string;
  updatedAt: string | null;
};

export type PosterMatch = {
  title: string;
  year: number | null;
  runtimeMinutes: number | null;
  posterUrl: string | null;
  source: "tmdb" | "itunes" | "wikipedia";
};

export type Suggestion = {
  id: number;
  title: string;
  releaseYear: number | null;
  suggestedBy: string | null;
  note: string | null;
  createdAt: string;
  dismissedAt: string | null;
};

export type SuggestionInput = {
  title: string;
  releaseYear: number | null;
  suggestedBy: string | null;
  note: string | null;
};

export type Award = {
  id: number;
  watchYear: number;
  category: string;
  movieId: number | null;
  blurb: string | null;
  sortOrder: number;
};

export type AwardInput = {
  watchYear: number;
  category: string;
  movieId: number | null;
  blurb: string | null;
  sortOrder: number;
};

export type AnalyticsRange = "7d" | "30d" | "all";

export type AnalyticsEventInput = {
  eventType: "page_view" | "movie_click";
  path: string;
  movieId?: number;
  referrer?: string;
};

export type AnalyticsDailyPoint = {
  day: string;
  views: number;
  visitors: number;
};

export type AnalyticsTopMovie = {
  movieId: number;
  title: string;
  posterUrl: string | null;
  rating: number;
  watchYear: number;
  clicks: number;
};

export type AnalyticsLocation = {
  label: string;
  country: string | null;
  views: number;
  visitors: number;
};

export type AnalyticsPageStat = {
  path: string;
  views: number;
};

export type AnalyticsReferrer = {
  referrer: string;
  views: number;
};

export type AnalyticsRecentEvent = {
  eventType: "page_view" | "movie_click";
  path: string;
  movieTitle: string | null;
  location: string;
  device: string;
  createdAt: string;
};

export type AnalyticsReport = {
  range: AnalyticsRange;
  totals: {
    views: number;
    uniqueVisitors: number;
    movieClicks: number;
  };
  daily: AnalyticsDailyPoint[];
  topMovies: AnalyticsTopMovie[];
  topLocations: AnalyticsLocation[];
  topPages: AnalyticsPageStat[];
  devices: {
    mobile: number;
    desktop: number;
  };
  topReferrers: AnalyticsReferrer[];
  recent: AnalyticsRecentEvent[];
};

export type LineupItem = {
  id: number;
  title: string;
  posterUrl: string | null;
  note: string;
  createdAt: string;
};

export type LineupInput = {
  title: string;
  posterUrl: string | null;
  note: string;
};

export type PromoteSuggestionResult = {
  item: LineupItem;
  alreadyInLineup: boolean;
};

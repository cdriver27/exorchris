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
  source: "itunes" | "wikipedia";
};

export type Suggestion = {
  id: number;
  title: string;
  releaseYear: number | null;
  suggestedBy: string | null;
  note: string | null;
  createdAt: string;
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

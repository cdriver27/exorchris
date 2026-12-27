import type { Movie } from "../shared/types";

export type Stats = {
  total: number;
  hours: number;
  timed: number;
  missing: number;
  average: number;
  highest: Movie | null;
  lowest: Movie | null;
  histogram: { score: number; count: number }[];
  years: { year: number; count: number; average: number }[];
  days: { day: number; average: number; count: number }[];
};

export function buildStats(movies: Movie[]): Stats {
  const total = movies.length;
  const timedMovies = movies.filter((movie) => movie.runtimeMinutes != null);
  const minutes = timedMovies.reduce((sum, movie) => sum + (movie.runtimeMinutes ?? 0), 0);
  const average = total ? movies.reduce((sum, movie) => sum + movie.rating, 0) / total : 0;
  const highest = movies.reduce<Movie | null>((best, movie) => {
    if (!best) return movie;
    if (movie.rating > best.rating) return movie;
    if (movie.rating === best.rating && movie.rank < best.rank) return movie;
    return best;
  }, null);
  const lowest = movies.reduce<Movie | null>((worst, movie) => {
    if (!worst) return movie;
    if (movie.rating < worst.rating) return movie;
    if (movie.rating === worst.rating && movie.rank > worst.rank) return movie;
    return worst;
  }, null);
  const histogram = Array.from({ length: 10 }, (_, index) => ({ score: index + 1, count: 0 }));
  for (const movie of movies) {
    const bin = movie.rating >= 10 ? 10 : Math.max(1, Math.floor(movie.rating));
    histogram[bin - 1].count += 1;
  }
  const byYear = new Map<number, Movie[]>();
  for (const movie of movies) {
    const list = byYear.get(movie.watchYear) ?? [];
    list.push(movie);
    byYear.set(movie.watchYear, list);
  }
  const years = [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, list]) => ({
      year,
      count: list.length,
      average: list.reduce((sum, movie) => sum + movie.rating, 0) / list.length,
    }));
  const days = Array.from({ length: 31 }, (_, index) => {
    const list = movies.filter((movie) => movie.octoberDay === index + 1);
    return {
      day: index + 1,
      count: list.length,
      average: list.length ? list.reduce((sum, movie) => sum + movie.rating, 0) / list.length : 0,
    };
  });
  return {
    total,
    hours: minutes / 60,
    timed: timedMovies.length,
    missing: total - timedMovies.length,
    average,
    highest,
    lowest,
    histogram,
    years,
    days,
  };
}

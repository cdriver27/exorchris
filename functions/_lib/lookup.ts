import type { PosterMatch } from "../../shared/types";
import { HttpError } from "./http";

type Query = {
  term: string;
  year?: number;
  exact?: string[];
  yearLock?: boolean;
  minYear?: number;
  wiki?: string;
};

const UA = "Exorchris/1.0 (personal horror ledger)";

const OVERRIDES: Record<string, Query> = {
  "saw 1": { term: "Saw", year: 2004, exact: ["saw"], yearLock: true },
  "wallace and gromit curse of the were-rabbit": { term: "Wallace & Gromit: The Curse of the Were-Rabbit", year: 2005, yearLock: true },
  it: { term: "It", year: 2017, exact: ["it"], yearLock: true },
  "it: chapter 2": { term: "It Chapter Two", year: 2019, exact: ["it chapter two", "it chapter 2"] },
  host: { term: "Host", year: 2020, exact: ["host"], yearLock: true, wiki: "Host (film)" },
  fnaf: { term: "Five Nights at Freddy's", year: 2023, wiki: "Five Nights at Freddy's (film)" },
  "evil dead 2013": { term: "Evil Dead", year: 2013, exact: ["evil dead"], yearLock: true },
  "evil dead (1981)": { term: "The Evil Dead", year: 1983, exact: ["the evil dead"], yearLock: true },
  "evil dead 2 (1987)": { term: "Evil Dead II", year: 1987, exact: ["evil dead ii", "evil dead 2"] },
  x: { term: "X", year: 2022, exact: ["x"], yearLock: true, wiki: "X (2022 film)" },
  creep: { term: "Creep", year: 2014, exact: ["creep"], yearLock: true },
  alien: { term: "Alien", year: 1979, exact: ["alien"], yearLock: true },
  scream: { term: "Scream", year: 1996, exact: ["scream"], yearLock: true },
  psycho: { term: "Psycho", year: 1960, exact: ["psycho"], yearLock: true },
  "the thing": { term: "The Thing", year: 1982, exact: ["the thing"], yearLock: true },
  devil: { term: "Devil", year: 2010, exact: ["devil"], yearLock: true },
  haunt: { term: "Haunt", year: 2019, exact: ["haunt"], yearLock: true },
  terrifier: { term: "Terrifier", year: 2016, exact: ["terrifier"] },
  "the grudge": { term: "The Grudge", year: 2004, exact: ["the grudge"] },
  "child's play": { term: "Child's Play", year: 1988, exact: ["child s play"] },
  "pet semetary": { term: "Pet Sematary", year: 1989, exact: ["pet sematary"] },
  "halloween (1978)": { term: "Halloween", year: 1978, exact: ["halloween"], yearLock: true },
  "halloween 2": { term: "Halloween II", year: 1981, exact: ["halloween ii", "halloween 2"] },
  "halloween h20": { term: "Halloween H20: 20 Years Later", year: 1998 },
  "v/h/s": { term: "V/H/S", year: 2012, exact: ["v h s"] },
  "american werewolf in london": { term: "An American Werewolf in London", year: 1981 },
  "cabinet of caligari": { term: "The Cabinet of Dr. Caligari", year: 1920, wiki: "The Cabinet of Dr. Caligari" },
  "le manior de diable": { term: "Le Manoir du Diable", year: 1896, wiki: "The House of the Devil (1896 film)" },
  "freddy v jason": { term: "Freddy vs. Jason", year: 2003 },
  "scooby doo and the witches ghost": { term: "Scooby-Doo and the Witch's Ghost", year: 1999 },
  "scooby doo (2002)": { term: "Scooby-Doo", year: 2002, exact: ["scooby doo"] },
  "hell house llc 2": { term: "Hell House LLC II: The Abaddon Hotel", year: 2018 },
  "the mothman project": { term: "The Mothman Prophecies", year: 2002, wiki: "The Mothman Prophecies (film)" },
  "the mummy (2026)": { term: "Lee Cronin's The Mummy", year: 2026, minYear: 2025, exact: ["the mummy", "lee cronin s the mummy"] },
  "resident evil (2026)": { term: "Resident Evil", year: 2026, minYear: 2025 },
  clayface: { term: "Clayface", year: 2026, minYear: 2025, exact: ["clayface"] },
  "hokum (2026)": { term: "Hokum", year: 2026, minYear: 2024, exact: ["hokum"] },
  obsession: { term: "Obsession", year: 2025, wiki: "Obsession (2025 film)" },
  passenger: { term: "The Passenger", year: 2023, exact: ["the passenger"] },
  "waterpark shark": { term: "Water Park Shark", year: 2026 },
  "trick r treat": { term: "Trick 'r Treat", year: 2007 },
  "hole in the ground": { term: "The Hole in the Ground", year: 2019 },
  "taking of deborah logan": { term: "The Taking of Deborah Logan", year: 2014 },
  "slumber party massacre": { term: "The Slumber Party Massacre", year: 1982 },
};

function normKey(value: string): string {
  return value.toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ").trim();
}

function normMatch(value: string): string {
  return value
    .toLowerCase()
    .replaceAll("&", " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveQuery(raw: string): Query {
  const trimmed = raw.trim();
  const override = OVERRIDES[normKey(trimmed)];
  if (override) return override;
  const yearMatch = trimmed.match(/^(.*)\((\d{4})\)\s*$/);
  if (yearMatch) return { term: yearMatch[1].trim(), year: Number(yearMatch[2]), yearLock: true };
  return { term: trimmed };
}

function yearOf(value: string | undefined): number | null {
  if (!value) return null;
  const match = value.match(/\d{4}/);
  return match ? Number(match[0]) : null;
}

function bareTitle(value: string): string {
  return value.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
}

function scoreTitle(candidate: string, year: number | null, query: Query): number {
  const left = normMatch(bareTitle(candidate));
  const right = normMatch(query.term);
  let score = 0;
  if (left === right) score += 100;
  else if (left.startsWith(right) || right.startsWith(left)) score += 70;
  else if (left.includes(right) || right.includes(left)) score += 40;
  const wanted = new Set(right.split(" ").filter(Boolean));
  const extra = left.split(" ").filter((word) => word && !wanted.has(word));
  score -= extra.length * 12;
  if (query.year != null && year != null) {
    const gap = Math.abs(query.year - year);
    if (gap === 0) score += 50;
    else if (gap === 1) score += 24;
    else if (gap > 2) score -= 30;
  }
  if (/soundtrack|trailer|behind the scenes|concert|karaoke/.test(left)) score -= 40;
  return score;
}

function acceptable(candidate: string, year: number | null, query: Query, score: number): boolean {
  const matched = normMatch(candidate);
  if (query.exact && !query.exact.includes(matched)) return false;
  if (query.yearLock && query.year != null && (year == null || Math.abs(year - query.year) > 1)) return false;
  if (query.minYear != null && (year == null || year < query.minYear)) return false;
  return score >= 64;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { "user-agent": UA, accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`lookup ${response.status}`);
  return response.json();
}

function artwork(url: string | undefined): string | null {
  if (!url || !url.startsWith("https://")) return null;
  return url.replace(/\/\d+x\d+bb(?=\.)/, "/600x600bb");
}

async function searchItunes(query: Query): Promise<PosterMatch[]> {
  const attempts = [
    `https://itunes.apple.com/search?${new URLSearchParams({ term: query.term, media: "movie", entity: "movie", limit: "8", country: "US" })}`,
    `https://itunes.apple.com/search?${new URLSearchParams({ term: query.year ? `${query.term} ${query.year}` : query.term, limit: "25", country: "US" })}`,
  ];
  const matches: PosterMatch[] = [];
  for (const url of attempts) {
    try {
      const data = (await fetchJson(url)) as {
        results?: Array<Record<string, unknown>>;
      };
      for (const item of data.results ?? []) {
        if (item.kind && item.kind !== "feature-movie") continue;
        const title = String(item.trackName ?? "");
        if (!title) continue;
        const year = yearOf(typeof item.releaseDate === "string" ? item.releaseDate : undefined);
        const score = scoreTitle(title, year, query);
        if (!acceptable(title, year, query, score)) continue;
        const millis = typeof item.trackTimeMillis === "number" ? item.trackTimeMillis : null;
        const runtime = millis ? Math.round(millis / 60000) : null;
        matches.push({
          title,
          year,
          runtimeMinutes: runtime && runtime >= 1 && runtime <= 600 ? runtime : null,
          posterUrl: artwork(typeof item.artworkUrl100 === "string" ? item.artworkUrl100 : undefined),
          source: "itunes",
        });
      }
      if (matches.length > 0) break;
    } catch {
      // Try the next source.
    }
  }
  return matches;
}

function enlargeThumb(thumb: string | undefined, original: string | undefined): string | null {
  const source = thumb || original;
  if (!source || !source.startsWith("https://")) return null;
  const clean = source.split("?")[0];
  if (thumb) return clean.replace(/\/\d+px-/, "/500px-");
  return clean;
}

function runtimeFromWikitext(wikitext: string): number | null {
  const match = wikitext.match(/\|\s*runtime\s*=([\s\S]{0,900})/i);
  if (!match) return null;
  const block = match[1].split(/\n\|\s*[A-Za-z0-9_]+\s*=/)[0] ?? "";
  const found: { minutes: number; line: string }[] = [];
  for (const line of block.split(/\n|<br\s*\/?>/i)) {
    for (const item of line.matchAll(/(\d{1,3})\s*minutes/gi)) {
      const minutes = Number(item[1]);
      if (minutes >= 1 && minutes <= 400) found.push({ minutes, line });
    }
  }
  for (const item of found) {
    if (item.minutes >= 40 && item.minutes <= 300 && /United States|\(US\)|theatrical/i.test(item.line)) {
      return item.minutes;
    }
  }
  for (const item of found) {
    const around = item.line.toLowerCase();
    if (item.minutes >= 40 && item.minutes <= 300 && !around.includes("premiere") && !around.includes("festival")) {
      return item.minutes;
    }
  }
  return found.find((item) => !item.line.toLowerCase().includes("premiere"))?.minutes ?? found[0]?.minutes ?? null;
}

async function searchWikipedia(query: Query): Promise<PosterMatch | null> {
  let page = query.wiki;
  if (!page) {
    const searchUrl =
      "https://en.wikipedia.org/w/api.php?" +
      new URLSearchParams({
        action: "query",
        list: "search",
        srsearch: `${query.term} ${query.year ?? ""} film`.trim(),
        srlimit: "5",
        format: "json",
        utf8: "1",
      });
    try {
      const data = (await fetchJson(searchUrl)) as { query?: { search?: Array<{ title: string }> } };
      const hits = data.query?.search ?? [];
      page = hits.find((hit) => /film/i.test(hit.title))?.title ?? hits[0]?.title;
    } catch {
      return null;
    }
  }
  if (!page) return null;
  try {
    const summary = (await fetchJson(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(page)}`,
    )) as {
      type?: string;
      title?: string;
      description?: string;
      thumbnail?: { source?: string };
      originalimage?: { source?: string };
    };
    if (summary.type === "disambiguation" || summary.type === "https://mediawiki.org/wiki/HyperSwitch/errors/not_found") {
      return null;
    }
    const title = summary.title ?? page;
    const yearMatch = `${summary.description ?? ""} ${title}`.match(/\b(18|19|20)\d{2}\b/);
    const year = yearMatch ? Number(yearMatch[0]) : null;
    const score = scoreTitle(title, year, query);
    if (!query.wiki && !acceptable(title.replace(/\(.*\)/, ""), year, query, score) && score < 70) return null;
    let runtime: number | null = null;
    try {
      const parsed = (await fetchJson(
        "https://en.wikipedia.org/w/api.php?" +
          new URLSearchParams({
            action: "query",
            prop: "revisions",
            rvprop: "content",
            rvslots: "main",
            redirects: "1",
            format: "json",
            titles: page,
          }),
      )) as {
        query?: { pages?: Record<string, { revisions?: Array<{ slots?: { main?: { "*"?: string } }; "*"?: string }> }> };
      };
      const pageData = Object.values(parsed.query?.pages ?? {})[0];
      const revision = pageData?.revisions?.[0];
      const wikitext = revision?.slots?.main?.["*"] ?? revision?.["*"] ?? "";
      runtime = runtimeFromWikitext(wikitext);
    } catch {
      runtime = null;
    }
    return {
      title,
      year,
      runtimeMinutes: runtime,
      posterUrl: enlargeThumb(summary.thumbnail?.source, summary.originalimage?.source),
      source: "wikipedia",
    };
  } catch {
    return null;
  }
}

type TmdbMovie = {
  id?: number;
  title?: string;
  original_title?: string;
  original_language?: string;
  release_date?: string;
  poster_path?: string | null;
  vote_count?: number;
  popularity?: number;
  adult?: boolean;
};

async function searchTmdb(query: Query, rawKey: string, reportErrors = false): Promise<PosterMatch[]> {
  const key = rawKey.trim();
  if (!key) return [];

  const bearer = key.includes(".") || key.length > 64;
  async function request(path: string, params: Record<string, string> = {}): Promise<unknown> {
    const url = new URL("https://api.themoviedb.org/3" + path);
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
    if (!bearer) url.searchParams.set("api_key", key);
    const headers: Record<string, string> = { "user-agent": UA, accept: "application/json" };
    if (bearer) headers.authorization = "Bearer " + key;
    const response = await fetch(url.toString(), {
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("lookup " + response.status);
    return response.json();
  }

  type Candidate = { id: number; score: number; votes: number; popularity: number; match: PosterMatch };

  async function search(withYear: boolean): Promise<Candidate[]> {
    const params: Record<string, string> = {
      query: query.term,
      include_adult: "false",
      language: "en-US",
    };
    if (withYear && query.year != null) params.primary_release_year = String(query.year);
    const data = (await request("/search/movie", params)) as { results?: TmdbMovie[] };
    const candidates: Candidate[] = [];
    const seen = new Set<number>();
    for (const item of Array.isArray(data?.results) ? data.results : []) {
      if (!item || typeof item.id !== "number" || typeof item.title !== "string" || !item.title) continue;
      if (item.adult || seen.has(item.id)) continue;
      if (typeof item.poster_path !== "string" || !item.poster_path.startsWith("/")) continue;
      const year = yearOf(typeof item.release_date === "string" ? item.release_date : undefined);
      const titles = [item.title];
      if (typeof item.original_title === "string" && item.original_title && item.original_title !== item.title) {
        titles.push(item.original_title);
      }
      const scores = titles
        .map((title) => ({ title, score: scoreTitle(title, year, query) }))
        .filter(({ title, score }) => acceptable(title, year, query, score))
        .map(({ score }) => score);
      if (scores.length === 0) continue;
      seen.add(item.id);
      const votes = typeof item.vote_count === "number" && Number.isFinite(item.vote_count) ? item.vote_count : 0;
      const popularity = typeof item.popularity === "number" && Number.isFinite(item.popularity) ? item.popularity : 0;
      const popularityBoost = Math.min(35, Math.log10(votes + 1) * 9);
      const langBoost = item.original_language === "en" ? 6 : 0;
      candidates.push({
        id: item.id,
        score: Math.max(...scores) + popularityBoost + langBoost,
        votes,
        popularity,
        match: {
          title: item.title,
          year,
          runtimeMinutes: null,
          posterUrl: "https://image.tmdb.org/t/p/w780" + item.poster_path,
          source: "tmdb",
        },
      });
    }
    return candidates;
  }

  try {
    const batches = query.year != null ? await Promise.all([search(false), search(true)]) : [await search(false)];
    const byId = new Map<number, Candidate>();
    for (const batch of batches) {
      for (const candidate of batch) {
        const existing = byId.get(candidate.id);
        if (!existing || candidate.score > existing.score) byId.set(candidate.id, candidate);
      }
    }
    const candidates = Array.from(byId.values())
      .sort((a, b) => b.score - a.score || b.votes - a.votes || b.popularity - a.popularity)
      .slice(0, 5);
    const top = candidates[0];
    if (top) {
      try {
        const details = (await request("/movie/" + top.id, { language: "en-US" })) as { runtime?: number | null };
        const runtime = details?.runtime;
        if (typeof runtime === "number" && Number.isInteger(runtime) && runtime >= 1 && runtime <= 600) {
          top.match.runtimeMinutes = runtime;
        }
      } catch {
        // Keep the poster if runtime is unavailable.
      }
    }
    return candidates.map((candidate) => candidate.match);
  } catch (error) {
    if (reportErrors) {
      const message = error instanceof Error ? error.message : "";
      if (message === "lookup 401" || message === "lookup 403") {
        throw new HttpError(502, "TMDB rejected TMDB_API_KEY.");
      }
      if (message === "lookup 429") {
        throw new HttpError(502, "TMDB is receiving too many requests. Try again shortly.");
      }
      throw new HttpError(502, "TMDB could not be reached. Try again.");
    }
    return [];
  }
}

export async function findTmdbPoster(rawTitle: string, tmdbApiKey: string): Promise<PosterMatch | null> {
  const matches = await searchTmdb(resolveQuery(rawTitle), tmdbApiKey, true);
  return matches[0] ?? null;
}

export async function findPosters(rawTitle: string, tmdbApiKey?: string): Promise<PosterMatch[]> {
  const query = resolveQuery(rawTitle);
  const [tmdb, itunes, wiki] = await Promise.all([
    tmdbApiKey?.trim() ? searchTmdb(query, tmdbApiKey) : Promise.resolve([]),
    searchItunes(query),
    searchWikipedia(query),
  ]);
  const all = [...tmdb, ...(wiki ? [wiki] : []), ...itunes];
  const seen = new Set<string>();
  const unique: PosterMatch[] = [];
  for (const match of all) {
    const key = `${match.source}:${match.title}:${match.year ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!match.posterUrl && match.runtimeMinutes == null) continue;
    unique.push(match);
  }
  return unique.slice(0, 5);
}

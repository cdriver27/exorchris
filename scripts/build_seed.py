#!/usr/bin/env python3
"""Build migrations/0002_seed.sql from the Movies sheet export.

Posters and runtimes come from the Wikipedia REST API and page wikitext.
Titles, ratings, October day, year, and best-to-worst rank stay as entered.
"""

from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSV_CANDIDATES = [
    ROOT / "data" / "horror-movies.csv",
    Path("/home/ubuntu/.cursor/projects/agent/uploads/horror-movies_3813.csv"),
]
CACHE_PATH = ROOT / "data" / ".cache" / "wiki.json"
CATALOG_PATH = ROOT / "data" / "catalog.json"
SEED_PATH = ROOT / "migrations" / "0002_seed.sql"
UA = "Exorchris/1.0 (personal horror ledger; catalog seed)"

# Display title -> Wikipedia page. None means a typographic card, no guessed film.
WIKI: dict[str, str | None] = {
    "Saw 1": "Saw (film)",
    "Saw X": "Saw X",
    "Sinister": "Sinister (film)",
    "skinamarink": "Skinamarink",
    "The Blair Witch Project": "The Blair Witch Project",
    "Terrifier 2": "Terrifier 2",
    "Killer Klowns From Outer Space": "Killer Klowns from Outer Space",
    "Halloween (1978)": "Halloween (1978 film)",
    "It": "It (2017 film)",
    "It: Chapter 2": "It Chapter Two",
    "Evil Dead Rise": "Evil Dead Rise",
    "Talk To Me": "Talk to Me (2022 film)",
    "Friday the 13th": "Friday the 13th (1980 film)",
    "The Chair": "The Chair (film)",
    "Night Swim": "Night Swim",
    "Other Side of the Box": None,
    "host": "Host (film)",
    "Hell House LLC": "Hell House LLC",
    "Midsommar": "Midsommar",
    "Slotherhouse": "Slotherhouse",
    "Scream": "Scream (1996 film)",
    "the gillymuck": None,
    "Lippy": None,
    "The rizzle": None,
    "Grave Encounters": "Grave Encounters",
    "It Follows": "It Follows",
    "FNAF": "Five Nights at Freddy's (film)",
    "Hole in The Ground": "The Hole in the Ground (2019 film)",
    "Evil Dead 2013": "Evil Dead (2013 film)",
    "Polaroid": "Polaroid (film)",
    "Trick R Treat": "Trick 'r Treat",
    "The Shining": "The Shining (film)",
    "The Exorcist": "The Exorcist",
    "Alien": "Alien (film)",
    "Hereditary": "Hereditary (film)",
    "Creep": "Creep (2014 film)",
    "Smile 2": "Smile 2",
    "Terrifier": "Terrifier",
    "The Babadook": "The Babadook",
    "Halloween H20": "Halloween H20: 20 Years Later",
    "Coraline": "Coraline (film)",
    "Taking of Deborah Logan": "The Taking of Deborah Logan",
    "Poltergeist": "Poltergeist (1982 film)",
    "Haunt": "Haunt (2019 film)",
    "Devil": "Devil (2010 film)",
    "As Above So Below": "As Above, So Below (film)",
    "Scream 2": "Scream 2",
    "Terrifier 3": "Terrifier 3",
    "Monster House": "Monster House (film)",
    "I See You": "I See You (2019 film)",
    "Slumber Party Massacre": "The Slumber Party Massacre",
    "X": "X (2022 film)",
    "In a Violent Nature": "In a Violent Nature",
    "The Mist": "The Mist (film)",
    "Hubie Halloween": "Hubie Halloween",
    "Child's Play": "Child's Play (1988 film)",
    "Leprechaun": "Leprechaun (film)",
    "The Texas Chainsaw Massacre (2003)": "The Texas Chainsaw Massacre (2003 film)",
    "Darkness Falls": "Darkness Falls (2003 film)",
    "The Grudge": "The Grudge",
    "The Jester": "The Jester (2023 film)",
    "V/H/S": "V/H/S",
    "The Cabin in the Woods": "The Cabin in the Woods",
    "Pet Semetary": "Pet Sematary (1989 film)",
    "Tucker and Dale vs Evil": "Tucker & Dale vs. Evil",
    "Malignant": "Malignant (2021 film)",
    "Bring Her Back": "Bring Her Back",
    "Heretic": "Heretic (film)",
    "American werewolf in London": "An American Werewolf in London",
    "Cabinet of Caligari": "The Cabinet of Dr. Caligari",
    "The Monkey": "The Monkey (film)",
    "Lake Mungo": "Lake Mungo (film)",
    "Misery": "Misery (film)",
    "The Hills have eyes (2006)": "The Hills Have Eyes (2006 film)",
    "Oddity": "Oddity (film)",
    "A Quiet Place": "A Quiet Place",
    "Psycho": "Psycho (1960 film)",
    "The Strangers (2008)": "The Strangers (2008 film)",
    "The Substance": "The Substance",
    "The Conjuring": "The Conjuring",
    "Scooby Doo and The Witches Ghost": "Scooby-Doo! and the Witch's Ghost",
    "Candyman (1992)": "Candyman (1992 film)",
    "Hell House LLC 2": None,
    "Sinister 2": "Sinister 2",
    "Jigsaw": "Jigsaw (2017 film)",
    "Scooby Doo (2002)": "Scooby-Doo (film)",
    "Weapons": "Weapons (2025 film)",
    "Freddy V Jason": "Freddy vs. Jason",
    "Barbarian": "Barbarian (2022 film)",
    "Corpse Bride": "Corpse Bride",
    "Paranormal Activity": "Paranormal Activity",
    "Longlegs": "Longlegs",
    "Halloween 2": "Halloween II (1981 film)",
    "The Thing": "The Thing (1982 film)",
    "Hellraiser": "Hellraiser",
    "Savageland": "Savageland",
    "Resident Evil (2026)": "Resident Evil (2026 film)",
    "The Descent": "The Descent",
    "Wallace and Gromit Curse of the Were-Rabbit": "Wallace & Gromit: The Curse of the Were-Rabbit",
    "Mad God": "Mad God",
    "Creepshow": "Creepshow",
    "M3gan": "M3GAN",
    "Waterpark Shark": "Water Park Shark",
    "The Mummy (2026)": "Lee Cronin's The Mummy",
    "The Mothman Project": "The Mothman Prophecies (film)",
    "Hokum (2026)": "Hokum (film)",
    "Evil Dead (1981)": "The Evil Dead",
    "Invasion of The Body Snatchers (1956)": "Invasion of the Body Snatchers",
    "Obsession": "Obsession (2025 film)",
    "Caveat": "Caveat (film)",
    "The Ward": "The Ward (film)",
    "Passenger": "The Passenger (2023 American film)",
    "The Lost Boys": "The Lost Boys",
    "Sleepaway Camp": "Sleepaway Camp",
    "American Psycho": "American Psycho (film)",
    "I Know What You Did Last Summer": "I Know What You Did Last Summer",
    "Le Manior de Diable": "The House of the Devil (1896 film)",
    "The Ruins": "The Ruins (film)",
    "Stopmotion": "Stopmotion (film)",
    "Event Horizon": "Event Horizon (film)",
    "Sinners": "Sinners (2025 film)",
    "Clayface": "Clayface (film)",
    "Evil Dead 2 (1987)": "Evil Dead II",
    "The Sixth Sense": "The Sixth Sense",
}

ABOUT = """October is spoken for.

Chris Driver watches one horror movie a night, the first through the thirty-first, and puts a score out of ten on it before the month can close. Exorchris is that ledger. He started in 2023 and has kept the rule: thirty-one films, one seat, no skipping ahead.

The best sit at the top. The night a film was watched stays attached to it, because the 31st is not the same room as the 1st. A short with no poster keeps a printed card instead of a broken frame.

The scores belong to him. They are not a vote."""


def norm(value: str) -> str:
    return re.sub(r"\s+", " ", value.lower().replace("’", "'").replace("‘", "'")).strip()


def get_json(url: str) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    last: Exception | None = None
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return json.loads(response.read().decode())
        except urllib.error.HTTPError as error:
            last = error
            if error.code != 429 and error.code != 503:
                raise
            time.sleep(2.5 * (attempt + 1))
        except Exception as error:  # noqa: BLE001
            last = error
            time.sleep(1.2 * (attempt + 1))
    raise RuntimeError(f"failed {url}: {last}")


def load_cache() -> dict:
    if CACHE_PATH.exists():
        return json.loads(CACHE_PATH.read_text())
    return {}


def save_cache(cache: dict) -> None:
    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    CACHE_PATH.write_text(json.dumps(cache))


def summary(page: str, cache: dict) -> dict:
    key = f"summary:{page}"
    if key in cache:
        return cache[key]
    url = "https://en.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(page, safe="")
    try:
        data = get_json(url)
    except urllib.error.HTTPError as error:
        data = {"type": "missing", "status": error.code, "title": page}
    cache[key] = data
    save_cache(cache)
    return data


def enlarge(thumb: str | None, original: str | None) -> str | None:
    if thumb:
        clean = thumb.split("?")[0]
        return re.sub(r"/(\d+)px-", "/500px-", clean)
    if not original:
        return None
    clean = original.split("?")[0]
    if "/thumb/" in clean or not clean.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
        return clean
    parts = clean.split("/")
    try:
        index = parts.index("wikipedia")
    except ValueError:
        return clean
    filename = parts[-1]
    return "/".join(parts[: index + 2] + ["thumb"] + parts[index + 2 : -1] + [filename, f"500px-{filename}"])


def parse_runtime(wikitext: str) -> int | None:
    match = re.search(r"\|\s*runtime\s*=", wikitext, re.I)
    if not match:
        return None
    rest = wikitext[match.end() :]
    lines = rest.splitlines()
    block = []
    for index, line in enumerate(lines):
        if index and re.match(r"\|\s*[A-Za-z0-9_]+\s*=", line):
            break
        block.append(line)
        if len(block) > 12:
            break
    lines = []
    for raw in block:
        lines.extend(raw.split("<br"))
    found: list[tuple[int, str]] = []
    for line in lines:
        for item in re.finditer(r"(\d{1,3})\s*minutes", line, re.I):
            minutes = int(item.group(1))
            if 1 <= minutes <= 400:
                found.append((minutes, line))
    if not found:
        return None

    for minutes, line in found:
        if 40 <= minutes <= 300 and re.search(r"United States|\(US\)|theatrical", line, re.I):
            return minutes
    for minutes, line in found:
        around = line.lower()
        if 40 <= minutes <= 300 and "premiere" not in around and "festival" not in around:
            return minutes
    for minutes, line in found:
        if "premiere" not in line.lower():
            return minutes
    return found[0][0]


def fetch_runtimes(pages: list[str], cache: dict) -> dict[str, int | None]:
    missing = [page for page in pages if f"runtime:{page}" not in cache]
    for start in range(0, len(missing), 8):
        chunk = missing[start : start + 8]
        url = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(
            {
                "action": "query",
                "prop": "revisions",
                "rvprop": "content",
                "rvslots": "main",
                "redirects": 1,
                "format": "json",
                "titles": "|".join(chunk),
            }
        )
        data = get_json(url)
        query = data.get("query", {})
        redirect_to: dict[str, str] = {}
        for item in query.get("normalized", []) or []:
            redirect_to[item["from"]] = item["to"]
        for item in query.get("redirects", []) or []:
            redirect_to[item["from"]] = item["to"]
        by_title = {page["title"]: page for page in (query.get("pages") or {}).values()}
        resolved: dict[str, str] = {}
        for page in chunk:
            current = page
            for _ in range(5):
                nxt = redirect_to.get(current)
                if not nxt:
                    break
                current = nxt
            resolved[page] = current
        for page in chunk:
            payload = by_title.get(resolved.get(page, page)) or by_title.get(page) or {}
            revisions = payload.get("revisions") or []
            wikitext = ""
            if revisions:
                wikitext = revisions[0].get("slots", {}).get("main", {}).get("*") or revisions[0].get("*") or ""
            cache[f"runtime:{page}"] = parse_runtime(wikitext)
        time.sleep(0.25)
    return {page: cache.get(f"runtime:{page}") for page in pages}


def load_movies() -> list[dict]:
    path = next((item for item in CSV_CANDIDATES if item.exists()), None)
    if path is None:
        raise SystemExit("horror-movies.csv not found")
    import csv

    rows = list(csv.reader(path.open(encoding="utf-8", errors="replace")))
    chrono: dict[str, dict] = {}
    order: list[str] = []
    for row in rows[1:]:
        row = row + [""] * (8 - len(row))
        title = row[3].strip()
        if not title:
            continue
        key = norm(title)
        chrono[key] = {
            "title": title,
            "octoberDay": int(float(row[0])),
            "watchYear": int(float(row[1])),
            "rating": round(float(row[2]), 1),
        }
        order.append(key)
    ranked: list[dict] = []
    for row in rows[1:]:
        row = row + [""] * (8 - len(row))
        title = row[7].strip()
        if not title:
            continue
        key = norm(title)
        movie = chrono[key]
        ranked.append(
            {
                **movie,
                "rank": int(float(row[5])),
                "rankRating": round(float(row[6]), 1),
            }
        )
    if len(ranked) != len(chrono):
        raise SystemExit(f"rank/chrono mismatch {len(ranked)} vs {len(chrono)}")
    for movie in ranked:
        if movie["rating"] != movie["rankRating"]:
            raise SystemExit(f"rating mismatch for {movie['title']}")
    ranked.sort(key=lambda item: item["rank"])
    return ranked


def sql_string(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def main() -> None:
    movies = load_movies()
    missing_map = [movie["title"] for movie in movies if movie["title"] not in WIKI]
    if missing_map:
        raise SystemExit("missing wiki map for: " + ", ".join(missing_map))

    cache = load_cache()
    pages = sorted({page for page in WIKI.values() if page})
    for index, page in enumerate(pages, start=1):
        summary(page, cache)
        if index % 5 == 0:
            save_cache(cache)
        time.sleep(0.35)
    save_cache(cache)
    runtimes = fetch_runtimes(pages, cache)
    save_cache(cache)

    catalog = []
    for movie in movies:
        page = WIKI[movie["title"]]
        poster = None
        runtime = None
        extract = ""
        wiki_title = None
        if page:
            info = cache.get(f"summary:{page}") or {}
            wiki_title = info.get("title")
            extract = (info.get("extract") or info.get("description") or "").replace("\n", " ")
            if info.get("type") == "missing":
                extract = f"MISSING {info.get('status')}"
            thumb = (info.get("thumbnail") or {}).get("source")
            original = (info.get("originalimage") or {}).get("source")
            if info.get("type") != "disambiguation" and info.get("type") != "missing":
                poster = enlarge(thumb, original)
                runtime = runtimes.get(page)
        catalog.append(
            {
                **{key: movie[key] for key in ("title", "rating", "octoberDay", "watchYear", "rank")},
                "runtimeMinutes": runtime,
                "posterUrl": poster,
                "wiki": page,
                "wikiTitle": wiki_title,
                "extract": extract[:180],
            }
        )

    CATALOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    CATALOG_PATH.write_text(json.dumps(catalog, indent=2) + "\n")

    values = []
    for movie in catalog:
        runtime_sql = "null" if movie["runtimeMinutes"] is None else str(int(movie["runtimeMinutes"]))
        poster_sql = "null" if not movie["posterUrl"] else sql_string(movie["posterUrl"])
        values.append(
            "("
            + ", ".join(
                [
                    sql_string(movie["title"]),
                    f"{movie['rating']:.1f}",
                    str(movie["octoberDay"]),
                    str(movie["watchYear"]),
                    str(movie["rank"]),
                    runtime_sql,
                    poster_sql,
                    "''",
                ]
            )
            + ")"
        )

    sql = [
        "-- Seed reconciled from the Movies sheet. Posters and runtimes are reference data.",
        "insert into movies (title, rating, october_day, watch_year, rank, runtime_minutes, poster_url, description)",
        "values",
        ",\n".join(values) + ";",
        "",
        "insert into site_copy (id, about_body) values (1, " + sql_string(ABOUT) + ");",
        "",
    ]
    SEED_PATH.write_text("\n".join(sql))

    print(f"movies {len(catalog)}")
    print(f"posters {sum(1 for movie in catalog if movie['posterUrl'])}")
    print(f"runtimes {sum(1 for movie in catalog if movie['runtimeMinutes'])}")
    for movie in catalog:
        flag = "OK" if movie["posterUrl"] and movie["runtimeMinutes"] else "GAP"
        if movie["wiki"] is None:
            flag = "CARD"
        print(
            f"{flag:4} r{movie['rank']:03d} {movie['title']} -> {movie['wikiTitle'] or movie['wiki']} | "
            f"{movie['runtimeMinutes'] or '-'}m | {movie['extract'][:90]}"
        )


if __name__ == "__main__":
    main()

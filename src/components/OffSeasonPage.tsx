import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, FormEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import type { OffSeasonMovie, OffSeasonMovieInput, PosterMatch } from "../../shared/types";
import { formatOffSeasonDate, formatRating, titleSortKey } from "../../shared/format";
import {
  createOffSeasonMovie,
  deleteOffSeasonMovie,
  fetchOffSeasonMovies,
  lookupPoster,
  updateOffSeasonMovie,
  uploadPoster,
} from "../api";
import { spring, springSoft } from "../motion";
import { useAdmin } from "../state";
import { exportStoryCard } from "../storyCard";
import { Poster } from "./Poster";

type SortKey = "date" | "rating" | "title";

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: "date", label: "Date" },
  { value: "rating", label: "Rating" },
  { value: "title", label: "Title" },
];

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function yearOf(watchedDate: string): number | null {
  const match = /^(\d{4})-/.exec(watchedDate);
  return match ? Number(match[1]) : null;
}

function blankInput(): OffSeasonMovieInput {
  return {
    title: "",
    rating: 7,
    watchedDate: todayIsoDate(),
    description: "",
    posterUrl: null,
  };
}

function toInput(movie: OffSeasonMovie): OffSeasonMovieInput {
  return {
    title: movie.title,
    rating: movie.rating,
    watchedDate: movie.watchedDate,
    description: movie.description,
    posterUrl: movie.posterUrl,
  };
}

async function resizePosterFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read image file."));
      el.src = objectUrl;
    });
    const maxW = 520;
    const maxH = 780;
    const scale = Math.min(1, maxW / img.width, maxH / img.height);
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not available.");
    ctx.drawImage(img, 0, 0, width, height);
    let dataUrl = canvas.toDataURL("image/jpeg", 0.84);
    if (dataUrl.length > 420000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.68);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function OffSeasonPage() {
  const admin = useAdmin();
  const reduce = useReducedMotion();
  const [movies, setMovies] = useState<OffSeasonMovie[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("date");
  const [year, setYear] = useState<number | "all">("all");
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const reload = useCallback(async () => {
    try {
      setMovies(await fetchOffSeasonMovies());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load watches.");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const years = useMemo(() => {
    const set = new Set<number>();
    for (const movie of movies ?? []) {
      const y = yearOf(movie.watchedDate);
      if (y != null) set.add(y);
    }
    return [...set].sort((a, b) => b - a);
  }, [movies]);

  useEffect(() => {
    if (year !== "all" && !years.includes(year)) {
      setYear("all");
    }
  }, [year, years]);

  const visible = useMemo(() => {
    const filtered = (movies ?? []).filter((movie) => {
      if (year !== "all" && yearOf(movie.watchedDate) !== year) return false;
      return true;
    });
    const copy = [...filtered];
    copy.sort((a, b) => {
      if (sort === "rating") return b.rating - a.rating || b.watchedDate.localeCompare(a.watchedDate) || b.id - a.id;
      if (sort === "title") return titleSortKey(a.title).localeCompare(titleSortKey(b.title));
      return b.watchedDate.localeCompare(a.watchedDate) || b.id - a.id;
    });
    return copy;
  }, [movies, sort, year]);

  const openMovie = movies?.find((movie) => movie.id === openId) ?? null;

  async function saveNew(input: OffSeasonMovieInput) {
    await createOffSeasonMovie(input);
    await reload();
    setCreating(false);
  }

  async function saveExisting(id: number, input: OffSeasonMovieInput) {
    await updateOffSeasonMovie(id, input);
    await reload();
  }

  async function remove(id: number) {
    await deleteOffSeasonMovie(id);
    setOpenId(null);
    await reload();
  }

  return (
    <div className="wrap offseason">
      <header className="offseason-head">
        <h1 className="offseason-title">Off-Season</h1>
        <div className="offseason-controls">
          <div className="offseason-group" role="radiogroup" aria-label="Sort by">
            {SORT_OPTIONS.map((option) => {
              const active = sort === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={active ? "offseason-tab on" : "offseason-tab"}
                  onClick={() => setSort(option.value)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {years.length > 1 ? (
            <div className="offseason-group" role="radiogroup" aria-label="Filter by year">
              <button
                type="button"
                role="radio"
                aria-checked={year === "all"}
                className={year === "all" ? "offseason-tab on" : "offseason-tab"}
                onClick={() => setYear("all")}
              >
                All
              </button>
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  role="radio"
                  aria-checked={year === y}
                  className={year === y ? "offseason-tab on" : "offseason-tab"}
                  onClick={() => setYear(y)}
                >
                  {y}
                </button>
              ))}
            </div>
          ) : null}

          {admin.unlocked ? (
            <button
              type="button"
              className="min-action-btn min-add-btn"
              onClick={() => {
                setCreating(true);
                setOpenId(null);
              }}
            >
              + Add watch
            </button>
          ) : null}
        </div>
      </header>

      {error ? <p className="banner">{error}</p> : null}

      <LayoutGroup>
        {movies == null ? (
          <div className="grid" aria-busy="true">
            {Array.from({ length: 10 }, (_, index) => (
              <div className="card skeleton" key={index}>
                <div className="frame" />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <p className="empty">Nothing logged yet.</p>
        ) : (
          <div className="grid">
            {visible.map((movie) => (
              <OffSeasonCard
                key={movie.id}
                movie={movie}
                hidden={openMovie?.id === movie.id}
                reduce={Boolean(reduce)}
                onOpen={() => setOpenId(movie.id)}
              />
            ))}
          </div>
        )}

        <OffSeasonSheet
          movie={openMovie}
          creating={creating}
          onClose={() => {
            setOpenId(null);
            setCreating(false);
          }}
          onCreate={saveNew}
          onUpdate={saveExisting}
          onDelete={remove}
        />
      </LayoutGroup>
    </div>
  );
}

function OffSeasonCard({
  movie,
  hidden,
  reduce,
  onOpen,
}: {
  movie: OffSeasonMovie;
  hidden: boolean;
  reduce: boolean;
  onOpen: () => void;
}) {
  const formattedDate = formatOffSeasonDate(movie.watchedDate);
  return (
    <motion.button
      type="button"
      className="card score-card"
      onClick={onOpen}
      whileTap={reduce ? undefined : { scale: 0.97 }}
      transition={reduce ? { duration: 0.01 } : spring}
      aria-label={`${movie.title}, rated ${formatRating(movie.rating)} out of 10, ${formattedDate}`}
    >
      <div className="poster-slot">
        {hidden ? <div className="frame" /> : <Poster movie={movie} layoutId={`offseason-poster-${movie.id}`} />}
      </div>
      <div className="card-foot">
        <span className="big-score">
          {formatRating(movie.rating)}
          <small>/10</small>
        </span>
        <span className="card-right">
          <span className="card-title">{movie.title}</span>
          <span className="card-date">{formattedDate}</span>
        </span>
      </div>
    </motion.button>
  );
}

function OffSeasonSheet({
  movie,
  creating,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: {
  movie: OffSeasonMovie | null;
  creating: boolean;
  onClose: () => void;
  onCreate: (input: OffSeasonMovieInput) => Promise<void>;
  onUpdate: (id: number, input: OffSeasonMovieInput) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const open = creating || movie != null;
  const reduce = useReducedMotion();
  const admin = useAdmin();
  const [editing, setEditing] = useState(creating);
  const [confirming, setConfirming] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEditing(creating);
    setConfirming(false);
    setExporting(false);
    setError(null);
  }, [creating, movie?.id]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, open]);

  const sheet = (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={reduce ? { duration: 0.01 } : { duration: 0.2 }}
          onMouseDown={onClose}
        >
          <motion.div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={creating ? "Add watch" : movie?.title}
            initial={reduce ? false : { y: 36, opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? undefined : { y: 48, opacity: 0 }}
            transition={reduce ? { duration: 0.01 } : springSoft}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="sheet-top">
              <div className="grabber" aria-hidden="true" />
              <button type="button" className="close" onClick={onClose} autoFocus>
                Close
              </button>
            </div>
            <div className="sheet-body">
              {movie ? (
                <Poster movie={movie} layoutId={`offseason-poster-${movie.id}`} className="sheet-frame" />
              ) : (
                <Poster movie={{ title: "New watch", posterUrl: null }} className="sheet-frame" />
              )}
              <div className="sheet-copy">
                {editing ? (
                  <OffSeasonForm
                    key={creating ? "new" : movie?.id}
                    initial={movie ? toInput(movie) : blankInput()}
                    submitLabel={creating ? "Add watch" : "Save changes"}
                    onCancel={() => (creating ? onClose() : setEditing(false))}
                    onSubmit={async (input) => {
                      if (creating) await onCreate(input);
                      else if (movie) await onUpdate(movie.id, input);
                      setEditing(false);
                    }}
                  />
                ) : movie ? (
                  <>
                    <h2>{movie.title}</h2>
                    <p className="score">{formatRating(movie.rating)}</p>
                    <ul className="facts">
                      <li>{formatOffSeasonDate(movie.watchedDate)}</li>
                    </ul>
                    {movie.description ? <p className="notes">{movie.description}</p> : null}
                    {admin.unlocked ? (
                      <div className="sheet-actions">
                        <button type="button" className="solid" onClick={() => setEditing(true)}>
                          Revise
                        </button>
                        <button
                          type="button"
                          className="ghost"
                          disabled={exporting}
                          onClick={() => {
                            if (exporting) return;
                            setError(null);
                            setExporting(true);
                            void exportStoryCard(movie)
                              .catch((cause: unknown) => {
                                setError(cause instanceof Error ? cause.message : "Could not export story card.");
                              })
                              .finally(() => {
                                setExporting(false);
                              });
                          }}
                        >
                          {exporting ? "Exporting…" : "Story card"}
                        </button>
                        {confirming ? (
                          <div className="confirm">
                            <p>Remove {movie.title}?</p>
                            <button
                              type="button"
                              className="danger"
                              onClick={() => {
                                setError(null);
                                void onDelete(movie.id).catch((cause: unknown) => {
                                  setError(cause instanceof Error ? cause.message : "Could not remove.");
                                });
                              }}
                            >
                              Delete
                            </button>
                            <button type="button" className="ghost" onClick={() => setConfirming(false)}>
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button type="button" className="danger" onClick={() => setConfirming(true)}>
                            Delete
                          </button>
                        )}
                      </div>
                    ) : null}
                    {error ? <p className="form-error">{error}</p> : null}
                  </>
                ) : null}
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );

  return createPortal(sheet, document.body);
}

function OffSeasonForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: OffSeasonMovieInput;
  submitLabel: string;
  onSubmit: (input: OffSeasonMovieInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<OffSeasonMovieInput>(initial);
  const [ratingText, setRatingText] = useState(formatRating(initial.rating));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [looking, setLooking] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [matches, setMatches] = useState<PosterMatch[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isUploadedDataUrl = Boolean(draft.posterUrl?.startsWith("data:image/"));

  function patch(partial: Partial<OffSeasonMovieInput>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function applyMatch(match: PosterMatch) {
    setDraft((current) => ({ ...current, posterUrl: match.posterUrl }));
    const bits = [match.title, match.year ? String(match.year) : "", match.source].filter(Boolean);
    setNote(bits.join(" · "));
  }

  async function processFile(file: File) {
    if (!file.type.startsWith("image/")) {
      setError("Please drop an image file (JPG, PNG, or WebP).");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const dataUrl = await resizePosterFile(file);
      const url = await uploadPoster(dataUrl);
      patch({ posterUrl: url });
      const kb = Math.round((dataUrl.length * 3) / 4 / 1024);
      setNote(`Uploaded ${file.name || "photo"} (${kb} KB)`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not process image.");
    } finally {
      setUploading(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await processFile(file);
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) await processFile(file);
  }

  async function fetchPoster() {
    if (!draft.title.trim()) {
      setError("Enter a title first.");
      return;
    }
    setLooking(true);
    setError(null);
    setNote(null);
    try {
      const found = await lookupPoster(draft.title.trim());
      if (!found.best) {
        setMatches([]);
        setNote("No poster found. Paste an https image link or upload a photo.");
      } else {
        applyMatch(found.best);
        setMatches(found.alternatives);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Poster search failed.");
    } finally {
      setLooking(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const title = draft.title.trim();
    const rating = Number(ratingText);
    const watchedDate = draft.watchedDate.trim();
    if (!title) {
      setError("Give the film a title.");
      return;
    }
    if (!Number.isFinite(rating) || rating < 0 || rating > 10) {
      setError("Rating must be from 0 to 10.");
      return;
    }
    if (Math.abs(rating * 10 - Math.round(rating * 10)) > 1e-6) {
      setError("Rating can use one decimal place.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(watchedDate)) {
      setError("Pick a watch date.");
      return;
    }

    setBusy(true);
    try {
      await onSubmit({
        title,
        rating: Math.round(rating * 10) / 10,
        watchedDate,
        description: draft.description.trim(),
        posterUrl: draft.posterUrl?.trim() ? draft.posterUrl.trim() : null,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label className="field">
        <span>Title</span>
        <input
          value={draft.title}
          onChange={(event) => patch({ title: event.target.value })}
          maxLength={180}
          required
          autoFocus
        />
      </label>

      <div className="form-grid">
        <label className="field">
          <span>Rating</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            max="10"
            step="0.1"
            value={ratingText}
            onChange={(event) => setRatingText(event.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>Date</span>
          <input
            type="date"
            value={draft.watchedDate}
            onChange={(event) => patch({ watchedDate: event.target.value })}
            required
          />
        </label>
      </div>

      <div className="field">
        <span>Poster</span>
        <div className="poster-field">
          <input
            type={isUploadedDataUrl ? "text" : "url"}
            placeholder="https://… or upload below"
            value={isUploadedDataUrl ? "Uploaded image" : (draft.posterUrl ?? "")}
            readOnly={isUploadedDataUrl}
            onChange={(event) => patch({ posterUrl: event.target.value || null })}
          />
          <button type="button" className="ghost" onClick={fetchPoster} disabled={looking || uploading}>
            {looking ? "Searching…" : "Find poster"}
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || looking}
          >
            {uploading ? "Uploading…" : "Upload photo"}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            style={{ display: "none" }}
          />
        </div>
        <div
          className={dragging ? "poster-drop dragging" : "poster-drop"}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          style={{
            marginTop: "8px",
            padding: "12px 14px",
            borderRadius: "6px",
            border: dragging ? "1px dashed #9086c1" : "1px dashed rgba(236, 231, 220, 0.18)",
            background: dragging ? "rgba(144, 134, 193, 0.08)" : "rgba(255, 255, 255, 0.02)",
            color: "rgba(236, 231, 220, 0.66)",
            fontSize: "13px",
            textAlign: "center",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "12px",
            transition: "border-color 120ms ease, background 120ms ease",
          }}
        >
          {draft.posterUrl ? (
            <img
              src={draft.posterUrl}
              alt=""
              style={{ width: "36px", height: "54px", objectFit: "cover", borderRadius: "4px", flexShrink: 0 }}
            />
          ) : null}
          <span>
            {uploading
              ? "Processing image…"
              : dragging
                ? "Drop image here"
                : draft.posterUrl
                  ? "Drop a new image here or click to replace"
                  : "Drop an image here or click to upload"}
          </span>
          {draft.posterUrl ? (
            <button
              type="button"
              className="ghost"
              onClick={(event) => {
                event.stopPropagation();
                patch({ posterUrl: null });
                setNote(null);
              }}
              style={{ marginLeft: "auto", padding: "4px 10px", fontSize: "12px" }}
            >
              Clear
            </button>
          ) : null}
        </div>
        {note ? <p className="field-note">{note}</p> : null}
        {matches.length > 0 ? (
          <div className="match-list">
            {matches.map((match) => (
              <button
                key={`${match.source}-${match.title}-${match.year}`}
                type="button"
                className="match"
                onClick={() => applyMatch(match)}
              >
                {match.title}
                {match.year ? ` (${match.year})` : ""}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <label className="field">
        <span>Notes</span>
        <textarea
          rows={5}
          value={draft.description}
          onChange={(event) => patch({ description: event.target.value })}
          maxLength={4000}
        />
      </label>

      {error ? <p className="form-error">{error}</p> : null}

      <div className="form-actions">
        <button type="submit" className="solid" disabled={busy || uploading}>
          {busy ? "Saving…" : submitLabel}
        </button>
        <button type="button" className="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}

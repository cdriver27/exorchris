import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { Movie, MovieInput } from "../../shared/types";
import { formatRating, formatRuntime, formatWatch } from "../../shared/format";
import { springSoft } from "../motion";
import { Poster } from "./Poster";
import { MovieForm } from "./MovieForm";
import { useAdmin } from "../state";
import { computeYearRank, exportStoryCard } from "../storyCard";

type MovieSheetProps = {
  movie: Movie | null;
  movies?: readonly Movie[];
  creating: boolean;
  startEditing?: boolean;
  count: number;
  onClose: () => void;
  onCreate: (input: MovieInput) => Promise<void>;
  onUpdate: (id: number, input: MovieInput) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
};

function blank(count: number, year: number): MovieInput {
  return {
    title: "",
    rating: 5,
    octoberDay: 1,
    watchYear: year,
    rank: count + 1,
    runtimeMinutes: null,
    posterUrl: null,
    description: "",
  };
}

function toInput(movie: Movie): MovieInput {
  return {
    title: movie.title,
    rating: movie.rating,
    octoberDay: movie.octoberDay,
    watchYear: movie.watchYear,
    rank: movie.rank,
    runtimeMinutes: movie.runtimeMinutes,
    posterUrl: movie.posterUrl,
    description: movie.description,
  };
}

export function MovieSheet({ movie, movies = [], creating, startEditing = false, count, onClose, onCreate, onUpdate, onDelete }: MovieSheetProps) {
  const open = creating || movie != null;
  const reduce = useReducedMotion();
  const admin = useAdmin();
  const [editing, setEditing] = useState(creating || startEditing);
  const [confirming, setConfirming] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latestYear = movie?.watchYear ?? new Date().getFullYear();

  useEffect(() => {
    setEditing(creating || startEditing);
    setConfirming(false);
    setExporting(false);
    setError(null);
  }, [creating, startEditing, movie?.id]);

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
            aria-label={creating ? "Add a film" : movie?.title}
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
                <Poster movie={movie} layoutId={`poster-${movie.id}`} className="sheet-frame" />
              ) : (
                <Poster movie={{ title: "New title", posterUrl: null }} className="sheet-frame" />
              )}
              <div className="sheet-copy">
                {editing ? (
                  <MovieForm
                    key={creating ? "new" : movie?.id}
                    initial={movie ? toInput(movie) : blank(count, latestYear)}
                    submitLabel={creating ? "Add to the ledger" : "Save changes"}
                    onCancel={() => (creating ? onClose() : setEditing(false))}
                    onSubmit={async (input) => {
                      if (creating) await onCreate(input);
                      else if (movie) await onUpdate(movie.id, input);
                      setEditing(false);
                    }}
                  />
                ) : movie ? (
                  <>
                    <p className="kicker">Rank {String(movie.rank).padStart(2, "0")}</p>
                    <h2>{movie.title}</h2>
                    <p className="score">{formatRating(movie.rating)}</p>
                    <ul className="facts">
                      <li>{formatWatch(movie.octoberDay, movie.watchYear)}</li>
                      <li>{formatRuntime(movie.runtimeMinutes) ?? "Runtime unknown"}</li>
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
                            void exportStoryCard(movie, computeYearRank(movie, movies))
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
                            <p>Remove {movie.title} from the ledger?</p>
                            <button
                              type="button"
                              className="danger"
                              onClick={() => {
                                void onDelete(movie.id).catch((cause: unknown) => {
                                  setError(cause instanceof Error ? cause.message : "Could not remove it.");
                                });
                              }}
                            >
                              Remove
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

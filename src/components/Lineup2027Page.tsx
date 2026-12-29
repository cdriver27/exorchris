import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, FormEvent } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import type { LineupInput, LineupItem, PosterMatch } from "../../shared/types";
import {
  createLineupItem,
  deleteLineupItem,
  fetchLineup,
  lookupPoster,
  updateLineupItem,
  uploadPoster,
} from "../api";
import { spring, springSoft } from "../motion";
import { useAdmin } from "../state";
import { Poster } from "./Poster";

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

export function Lineup2027Page() {
  const admin = useAdmin();
  const reduce = useReducedMotion();

  const [items, setItems] = useState<LineupItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    document.title = "2027 Vault · Exorchris";
    return () => {
      document.title = "Exorchris — October Horror Rankings";
    };
  }, []);

  const reload = useCallback(async () => {
    try {
      setItems(await fetchLineup());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load 2027 Vault.");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const onRefresh = () => { void reload(); };
    window.addEventListener("exorchris:posters-refreshed", onRefresh);
    return () => window.removeEventListener("exorchris:posters-refreshed", onRefresh);
  }, [reload]);

  const openItem = items?.find((item) => item.id === openId) ?? null;

  async function handleCreate(input: LineupInput) {
    const created = await createLineupItem(input);
    setItems((prev) => [created, ...(prev ?? [])]);
    setCreating(false);
    setOpenId(created.id);
  }

  async function handleUpdate(id: number, input: LineupInput) {
    const updated = await updateLineupItem(id, input);
    setItems((prev) => (prev ?? []).map((item) => (item.id === id ? updated : item)));
  }

  async function handleDelete(id: number) {
    await deleteLineupItem(id);
    setItems((prev) => (prev ?? []).filter((item) => item.id !== id));
    setOpenId(null);
  }

  return (
    <div className="wrap lineup-page">
      <div className="lineup-head">
        <h1 className="lineup-title">2027 Vault</h1>
        {admin.unlocked ? (
          <button
            type="button"
            className="min-action-btn min-add-btn"
            onClick={() => {
              setOpenId(null);
              setCreating(true);
            }}
          >
            + Add movie
          </button>
        ) : null}
      </div>

      <p className="lineup-suggest-cta">
        Want me to watch a movie you love?{" "}
        <Link to="/suggest">Suggest one here.</Link>
      </p>

      {error ? <p className="form-error">{error}</p> : null}
      {!items && !error ? <p className="lede">Loading…</p> : null}
      {items && items.length === 0 ? <p className="lineup-empty">Nothing queued yet.</p> : null}

      <LayoutGroup>
        {items && items.length > 0 ? (
          <div className="grid lineup-grid">
            {items.map((item) => (
              <motion.button
                key={item.id}
                type="button"
                className="card score-card lineup-card"
                onClick={() => {
                  setCreating(false);
                  setOpenId(item.id);
                }}
                whileTap={reduce ? undefined : { scale: 0.97 }}
                transition={reduce ? { duration: 0.01 } : spring}
                aria-label={item.title}
              >
                <div className="poster-slot">
                  {openId === item.id ? (
                    <div className="frame" />
                  ) : (
                    <Poster
                      movie={{ title: item.title, posterUrl: item.posterUrl }}
                      layoutId={`lineup-poster-${item.id}`}
                    />
                  )}
                </div>
                <span className="lineup-card-title">{item.title}</span>
              </motion.button>
            ))}
          </div>
        ) : null}

        <LineupSheet
          item={openItem}
          creating={creating}
          onClose={() => {
            setOpenId(null);
            setCreating(false);
          }}
          onCreate={handleCreate}
          onUpdate={handleUpdate}
          onDelete={handleDelete}
        />
      </LayoutGroup>
    </div>
  );
}

function LineupSheet({
  item,
  creating,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: {
  item: LineupItem | null;
  creating: boolean;
  onClose: () => void;
  onCreate: (input: LineupInput) => Promise<void>;
  onUpdate: (id: number, input: LineupInput) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const open = creating || item != null;
  const reduce = useReducedMotion();
  const admin = useAdmin();
  const [editing, setEditing] = useState(creating);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEditing(creating);
    setConfirming(false);
    setError(null);
  }, [creating, item?.id]);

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
            aria-label={creating ? "Add a movie to 2027 Vault" : item?.title}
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
              {item ? (
                <Poster
                  movie={{ title: item.title, posterUrl: item.posterUrl }}
                  layoutId={`lineup-poster-${item.id}`}
                  className="sheet-frame"
                />
              ) : (
                <Poster movie={{ title: "2027 Vault", posterUrl: null }} className="sheet-frame" />
              )}
              <div className="sheet-copy">
                {editing && admin.unlocked ? (
                  <LineupForm
                    key={creating ? "new" : item?.id}
                    initial={
                      item
                        ? { title: item.title, posterUrl: item.posterUrl, note: item.note }
                        : { title: "", posterUrl: null, note: "" }
                    }
                    submitLabel={creating ? "Add to 2027 Vault" : "Save changes"}
                    onCancel={() => (creating ? onClose() : setEditing(false))}
                    onSubmit={async (input) => {
                      if (creating) await onCreate(input);
                      else if (item) await onUpdate(item.id, input);
                      setEditing(false);
                    }}
                  />
                ) : item ? (
                  <>
                    <p className="kicker">2027 Vault</p>
                    <h2>{item.title}</h2>
                    {item.note ? <p className="review">{item.note}</p> : null}
                    {error ? <p className="form-error">{error}</p> : null}
                    {admin.unlocked ? (
                      <div className="sheet-actions">
                        <button type="button" className="ghost" onClick={() => setEditing(true)}>
                          Edit
                        </button>
                        {confirming ? (
                          <button
                            type="button"
                            className="danger"
                            onClick={async () => {
                              setError(null);
                              try {
                                await onDelete(item.id);
                              } catch (cause) {
                                setError(cause instanceof Error ? cause.message : "Could not remove.");
                              }
                            }}
                          >
                            Confirm remove
                          </button>
                        ) : (
                          <button type="button" className="ghost" onClick={() => setConfirming(true)}>
                            Remove
                          </button>
                        )}
                      </div>
                    ) : null}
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

function LineupForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: LineupInput;
  submitLabel: string;
  onSubmit: (input: LineupInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<LineupInput>(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [looking, setLooking] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [lookupNote, setLookupNote] = useState<string | null>(null);
  const [matches, setMatches] = useState<PosterMatch[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isUploadedDataUrl = Boolean(draft.posterUrl?.startsWith("data:image/"));

  function patch(partial: Partial<LineupInput>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function applyMatch(match: PosterMatch) {
    patch({ posterUrl: match.posterUrl });
    const bits = [match.title, match.year ? String(match.year) : "", match.source].filter(Boolean);
    setLookupNote(bits.join(" · "));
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
      setLookupNote(`Uploaded ${file.name || "photo"} (${kb} KB)`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not process image.");
    } finally {
      setUploading(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) await processFile(file);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!dragging) setDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void processFile(file);
  }

  async function findPoster() {
    if (!draft.title.trim()) return;
    setLooking(true);
    setError(null);
    try {
      const result = await lookupPoster(draft.title.trim());
      const all = [result.best, ...result.alternatives].filter((item): item is PosterMatch => item != null);
      setMatches(all);
      if (result.best) applyMatch(result.best);
      else setLookupNote("No poster found. Drop an image below or paste a URL.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Lookup failed.");
    } finally {
      setLooking(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const title = draft.title.trim();
    if (!title) {
      setError("Enter a movie title.");
      return;
    }
    setBusy(true);
    try {
      await onSubmit({
        title,
        posterUrl: draft.posterUrl?.trim() ? draft.posterUrl.trim() : null,
        note: draft.note.trim(),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save.");
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={(e) => void submit(e)}>
      <label className="span-2">
        Title
        <input
          value={draft.title}
          onChange={(event) => patch({ title: event.target.value })}
          required
          maxLength={180}
          placeholder="e.g. Possession (1981)"
        />
      </label>

      <div className="span-2 find-row">
        <button type="button" className="ghost" onClick={() => void findPoster()} disabled={looking}>
          {looking ? "Searching…" : "Find poster"}
        </button>
        <div
          role="button"
          tabIndex={0}
          className={dragging ? "lineup-dropzone is-dragging" : "lineup-dropzone"}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={handleDragOver}
          onDragEnter={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {draft.posterUrl ? (
            <img src={draft.posterUrl} alt="" className="lineup-dropzone-thumb" />
          ) : null}
          <span>
            {uploading
              ? "Processing image…"
              : dragging
                ? "Drop poster image here"
                : "Drop a poster image here, or tap to upload"}
          </span>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(event) => void handleFileChange(event)}
        />
        {lookupNote ? <p className="note">{lookupNote}</p> : null}
        {matches.length > 1 ? (
          <div className="matches">
            {matches.map((match) => (
              <button
                type="button"
                key={`${match.source}-${match.title}-${match.year ?? "x"}`}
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

      <label className="span-2">
        Poster URL
        {isUploadedDataUrl ? (
          <div className="lineup-uploaded-row">
            <span>Uploaded image attached</span>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                patch({ posterUrl: null });
                setLookupNote(null);
              }}
            >
              Remove
            </button>
          </div>
        ) : (
          <input
            value={draft.posterUrl ?? ""}
            onChange={(event) => patch({ posterUrl: event.target.value || null })}
            placeholder="https://"
            inputMode="url"
          />
        )}
      </label>

      <label className="span-2">
        Note
        <textarea
          value={draft.note}
          onChange={(event) => patch({ note: event.target.value })}
          rows={3}
          maxLength={1000}
          placeholder="Optional"
        />
      </label>

      {error ? <p className="form-error span-2">{error}</p> : null}
      <div className="form-actions span-2">
        <button type="submit" className="solid" disabled={busy || uploading}>
          {busy ? "Saving…" : submitLabel}
        </button>
        <button type="button" className="ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

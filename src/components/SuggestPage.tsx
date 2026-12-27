import { useEffect, useState, type FormEvent } from "react";
import type { Suggestion } from "../../shared/types";
import { deleteSuggestion, fetchSuggestions, submitSuggestion } from "../api";
import { useAdmin } from "../state";

function formatDate(raw: string): string {
  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T") + "Z";
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function SuggestPage() {
  const admin = useAdmin();

  const [title, setTitle] = useState("");
  const [suggestedBy, setSuggestedBy] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<number | null>(null);

  useEffect(() => {
    document.title = "Suggest · Exorchris";
    return () => {
      document.title = "Exorchris — October Horror Rankings";
    };
  }, []);

  useEffect(() => {
    if (!admin.unlocked) {
      setSuggestions([]);
      setQueueError(null);
      return;
    }
    let active = true;
    setLoadingQueue(true);
    setQueueError(null);
    fetchSuggestions()
      .then((list) => {
        if (active) setSuggestions(list);
      })
      .catch((cause) => {
        if (active) setQueueError(cause instanceof Error ? cause.message : "Could not load suggestions.");
      })
      .finally(() => {
        if (active) setLoadingQueue(false);
      });
    return () => {
      active = false;
    };
  }, [admin.unlocked]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setConfirmed(false);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError("Enter a movie title.");
      return;
    }

    const trimmedName = suggestedBy.trim();
    if (!trimmedName) {
      setFormError("Enter your name.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitSuggestion({
        title: trimmedTitle,
        releaseYear: null,
        suggestedBy: trimmedName,
        note: note.trim() || null,
      });
      setTitle("");
      setSuggestedBy("");
      setNote("");
      setConfirmed(true);
      if (admin.unlocked) {
        setSuggestions((prev) => [created, ...prev]);
      }
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Could not send suggestion.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(id: number) {
    setRemovingId(id);
    setQueueError(null);
    try {
      await deleteSuggestion(id);
      setSuggestions((prev) => prev.filter((item) => item.id !== id));
    } catch (cause) {
      setQueueError(cause instanceof Error ? cause.message : "Could not remove suggestion.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="wrap suggest-page">
      <div className="suggest-head">
        <div className="about-rule" aria-hidden="true" />
        <h1 className="suggest-title">Suggest a Movie</h1>
        <p className="suggest-sub">Pitch a horror film for a future October.</p>
      </div>

      <form className="suggest-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <label className="suggest-field">
          <span className="suggest-label">Movie Title</span>
          <input
            type="text"
            className="suggest-input"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (confirmed) setConfirmed(false);
            }}
            placeholder="e.g. Possession"
            maxLength={160}
            required
          />
        </label>

        <label className="suggest-field">
          <span className="suggest-label">Your Name</span>
          <input
            type="text"
            className="suggest-input"
            value={suggestedBy}
            onChange={(e) => setSuggestedBy(e.target.value)}
            placeholder="Your name"
            maxLength={80}
            required
          />
        </label>

        <label className="suggest-field">
          <span className="suggest-label">Why should it make the cut? <span className="suggest-opt">Optional</span></span>
          <textarea
            className="suggest-input suggest-textarea"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="A short pitch, mood, or reason it belongs in October."
            maxLength={500}
          />
        </label>

        {formError ? <p className="suggest-msg suggest-err" role="alert">{formError}</p> : null}
        {confirmed ? (
          <p className="suggest-msg suggest-ok" role="status">
            Received. It&apos;s in the pile for next October.
          </p>
        ) : null}

        <div className="suggest-actions">
          <button type="submit" className="suggest-submit" disabled={submitting}>
            {submitting ? "Sending…" : "Send suggestion"}
          </button>
        </div>
      </form>

      {admin.unlocked ? (
        <section className="suggest-queue" aria-label="Submitted suggestions">
          <div className="suggest-queue-head">
            <h2>Submitted Suggestions</h2>
            <span className="suggest-count">{suggestions.length}</span>
          </div>

          {queueError ? <p className="suggest-msg suggest-err" role="alert">{queueError}</p> : null}

          {loadingQueue ? (
            <p className="suggest-empty">Loading queue…</p>
          ) : suggestions.length === 0 ? (
            <p className="suggest-empty">No suggestions in the pile yet.</p>
          ) : (
            <ul className="suggest-list">
              {suggestions.map((item) => (
                <li key={item.id} className="suggest-item">
                  <div className="suggest-item-main">
                    <div className="suggest-item-top">
                      <span className="suggest-item-title">{item.title}</span>
                      {item.releaseYear != null ? (
                        <span className="suggest-item-year">{item.releaseYear}</span>
                      ) : null}
                    </div>
                    {item.note ? <p className="suggest-item-note">{item.note}</p> : null}
                    <div className="suggest-item-meta">
                      <span>{item.suggestedBy ? `Suggested by ${item.suggestedBy}` : "Anonymous"}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDate(item.createdAt)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="suggest-remove"
                    disabled={removingId === item.id}
                    onClick={() => void handleRemove(item.id)}
                  >
                    {removingId === item.id ? "Removing…" : "Remove"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

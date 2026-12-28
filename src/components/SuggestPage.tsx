import { useEffect, useState, type FormEvent } from "react";
import { deleteSuggestion, dismissSuggestion, promoteSuggestion, submitSuggestion } from "../api";
import { useAdmin, useSuggestions } from "../state";

function formatDate(raw: string): string {
  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T") + "Z";
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

export function SuggestPage() {
  const admin = useAdmin();
  const {
    suggestions,
    loading: loadingQueue,
    error: suggestionsError,
    addLocal,
    markDismissedLocal,
    removeLocal,
  } = useSuggestions();

  const [title, setTitle] = useState("");
  const [suggestedBy, setSuggestedBy] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    document.title = "Suggest · Exorchris";
    return () => {
      document.title = "Exorchris — October Horror Rankings";
    };
  }, []);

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
        addLocal(created);
      }
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Could not send suggestion.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePromote(id: number) {
    setBusyId(id);
    setActionError(null);
    try {
      await promoteSuggestion(id);
      removeLocal(id);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Could not send to 2027 Vault.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDismiss(id: number) {
    setBusyId(id);
    setActionError(null);
    try {
      await dismissSuggestion(id);
      markDismissedLocal(id);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Could not dismiss notification.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: number) {
    setBusyId(id);
    setActionError(null);
    try {
      await deleteSuggestion(id);
      removeLocal(id);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Could not delete suggestion.");
    } finally {
      setBusyId(null);
    }
  }

  const queueError = actionError || suggestionsError;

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
          <span className="suggest-label">Why? <em className="suggest-opt">(optional)</em></span>
          <textarea
            className="suggest-input suggest-textarea"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="A quick pitch or why it belongs on the list…"
            rows={3}
            maxLength={500}
          />
        </label>

        {formError ? <p className="suggest-msg suggest-err" role="alert">{formError}</p> : null}
        {confirmed ? <p className="suggest-msg suggest-ok" role="status">Suggestion received. Thanks.</p> : null}

        <div className="suggest-actions">
          <button type="submit" className="suggest-submit" disabled={submitting}>
            {submitting ? "Sending…" : "Send Suggestion"}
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
                  <div className="suggest-item-actions">
                    <button
                      type="button"
                      className="suggest-promote"
                      disabled={busyId === item.id}
                      onClick={() => void handlePromote(item.id)}
                    >
                      Send to 2027 Vault
                    </button>
                    {!item.dismissedAt ? (
                      <button
                        type="button"
                        className="suggest-remove"
                        disabled={busyId === item.id}
                        onClick={() => void handleDismiss(item.id)}
                      >
                        Dismiss
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="trash-icon-btn"
                      aria-label="Delete suggestion"
                      title="Delete suggestion"
                      disabled={busyId === item.id}
                      onClick={() => void handleDelete(item.id)}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

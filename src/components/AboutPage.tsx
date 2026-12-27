import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useAdmin } from "../state";
import { fetchAbout, saveAbout } from "../api";

const DEFAULT_BODY =
  "Every October since 2023, I watch a horror movie every night of the month and score it out of 10. This is my running archive of all 31 nights each year—from all-time favorites to the ones that should have stayed buried.";

export function AboutPage() {
  const admin = useAdmin();
  const [body, setBody] = useState<string>(DEFAULT_BODY);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string>(DEFAULT_BODY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "About · Exorchris";
    void fetchAbout()
      .then((data) => {
        if (data.body && data.body.trim()) {
          setBody(data.body);
          setDraft(data.body);
        }
      })
      .catch(() => {
        // fallback to default copy
      });
    return () => {
      document.title = "Exorchris — October Horror Rankings";
    };
  }, []);

  useEffect(() => {
    if (!admin.unlocked && editing) setEditing(false);
  }, [admin.unlocked, editing]);

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const saved = await saveAbout(draft);
      setBody(saved.body);
      setDraft(saved.body);
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save About page.");
    } finally {
      setSaving(false);
    }
  }

  const paragraphs = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="wrap about-book">
      <div className="about-rule" aria-hidden="true" />
      <h1 className="about-book-title">Exorchris</h1>
      {editing && admin.unlocked ? (
        <form className="about-edit-form" onSubmit={handleSave}>
          <label>
            About text (blank line starts a new paragraph)
            <textarea
              rows={8}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              required
              maxLength={6000}
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <div className="about-edit-actions">
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setDraft(body);
                setError(null);
                setEditing(false);
              }}
            >
              Cancel
            </button>
            <button type="submit" className="solid" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      ) : (
        <>
          {paragraphs.map((text, idx) => (
            <p key={idx}>{text}</p>
          ))}
          <p className="about-signoff">Curated &amp; rated by Chris Driver.</p>
          {admin.unlocked ? (
            <div className="about-edit-bar">
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  setDraft(body);
                  setError(null);
                  setEditing(true);
                }}
              >
                Edit About
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

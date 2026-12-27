import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { springSoft } from "../motion";
import { useAdmin } from "../state";

export function LockDialog() {
  const admin = useAdmin();
  const reduce = useReducedMotion();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { lockOpen, setLockOpen } = admin;

  useEffect(() => {
    if (!lockOpen) return;
    setPasscode("");
    setError(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLockOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lockOpen, setLockOpen]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await admin.unlock(passcode);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not unlock.");
    } finally {
      setBusy(false);
    }
  }

  const dialog = (
    <AnimatePresence>
      {admin.lockOpen ? (
        <motion.div
          className="overlay lock-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={() => admin.setLockOpen(false)}
        >
          <motion.form
            className="lock-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lock-title"
            initial={reduce ? false : { y: 28, opacity: 0.7 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? undefined : { y: 24, opacity: 0 }}
            transition={reduce ? { duration: 0.01 } : springSoft}
            onMouseDown={(event) => event.stopPropagation()}
            onSubmit={submit}
          >
            <h2 id="lock-title">Editing lock</h2>
            <p>Viewing stays open. This only unlocks changes.</p>
            {admin.configured ? (
              <>
                <label>
                  Admin passcode
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={passcode}
                    onChange={(event) => setPasscode(event.target.value)}
                    autoFocus
                  />
                </label>
                {error ? <p className="form-error">{error}</p> : null}
                <div className="form-actions">
                  <button type="submit" className="solid" disabled={busy}>
                    {busy ? "Checking…" : "Unlock"}
                  </button>
                  <button type="button" className="ghost" onClick={() => admin.setLockOpen(false)}>
                    Close
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="note">Set ADMIN_PASSCODE and SESSION_SECRET in .dev.vars, then restart the dev server.</p>
                <button type="button" className="ghost" onClick={() => admin.setLockOpen(false)}>
                  Close
                </button>
              </>
            )}
          </motion.form>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );

  return createPortal(dialog, document.body);
}

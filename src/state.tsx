import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Movie, Suggestion } from "../shared/types";
import { fetchMovies, fetchSession, fetchSuggestions, lockAdmin, unlockAdmin } from "./api";

const PREVIEW_KEY = "exorchris_visitor_preview";

type MoviesContextValue = {
  movies: Movie[] | null;
  error: string | null;
  reload: () => Promise<void>;
};

type SuggestionsContextValue = {
  suggestions: Suggestion[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  addLocal: (suggestion: Suggestion) => void;
  markDismissedLocal: (id: number) => void;
  removeLocal: (id: number) => void;
};

type AdminContextValue = {
  unlocked: boolean;
  authenticated: boolean;
  configured: boolean;
  ready: boolean;
  error: string | null;
  lockOpen: boolean;
  setLockOpen: (open: boolean) => void;
  unlock: (passcode: string) => Promise<void>;
  toggleLock: () => void;
  lock: () => Promise<void>;
  signOut: () => Promise<void>;
};

const MoviesContext = createContext<MoviesContextValue | null>(null);
const SuggestionsContext = createContext<SuggestionsContextValue | null>(null);
const AdminContext = createContext<AdminContextValue | null>(null);

export function AppState({ children }: { children: React.ReactNode }) {
  const [movies, setMovies] = useState<Movie[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [previewAsVisitor, setPreviewAsVisitor] = useState(() => {
    try {
      return sessionStorage.getItem(PREVIEW_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [configured, setConfigured] = useState(false);
  const [ready, setReady] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [lockOpen, setLockOpen] = useState(false);

  const unlocked = authenticated && !previewAsVisitor;

  const setPreview = useCallback((next: boolean) => {
    setPreviewAsVisitor(next);
    try {
      if (next) sessionStorage.setItem(PREVIEW_KEY, "1");
      else sessionStorage.removeItem(PREVIEW_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const reload = useCallback(async () => {
    try {
      setMovies(await fetchMovies());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The ledger could not be opened.");
    }
  }, []);

  const reloadSuggestions = useCallback(async () => {
    if (!unlocked) {
      setSuggestions([]);
      setSuggestionsError(null);
      return;
    }
    setSuggestionsLoading(true);
    setSuggestionsError(null);
    try {
      const list = await fetchSuggestions();
      setSuggestions(list);
    } catch (cause) {
      setSuggestionsError(cause instanceof Error ? cause.message : "Could not load suggestions.");
    } finally {
      setSuggestionsLoading(false);
    }
  }, [unlocked]);

  useEffect(() => {
    void reload();
    void fetchSession()
      .then((session) => {
        setAuthenticated(session.unlocked);
        setConfigured(session.configured);
      })
      .catch(() => {
        setConfigured(false);
      })
      .finally(() => setReady(true));
  }, [reload]);

  useEffect(() => {
    void reloadSuggestions();
  }, [reloadSuggestions]);

  const addLocalSuggestion = useCallback((suggestion: Suggestion) => {
    setSuggestions((prev) => [suggestion, ...prev]);
  }, []);

  const markDismissedLocal = useCallback((id: number) => {
    const now = new Date().toISOString();
    setSuggestions((prev) =>
      prev.map((item) => (item.id === id ? { ...item, dismissedAt: item.dismissedAt ?? now } : item)),
    );
  }, []);

  const removeLocalSuggestion = useCallback((id: number) => {
    setSuggestions((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const signOut = useCallback(async () => {
    await lockAdmin();
    setAuthenticated(false);
    setPreview(false);
  }, [setPreview]);

  const admin = useMemo<AdminContextValue>(
    () => ({
      unlocked,
      authenticated,
      configured,
      ready,
      error: adminError,
      lockOpen,
      setLockOpen,
      unlock: async (passcode: string) => {
        setAdminError(null);
        try {
          await unlockAdmin(passcode);
          setAuthenticated(true);
          setPreview(false);
          setLockOpen(false);
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : "Could not unlock.";
          setAdminError(message);
          throw cause;
        }
      },
      toggleLock: () => {
        if (unlocked) {
          setPreview(true);
        } else if (authenticated) {
          setPreview(false);
        } else {
          setLockOpen(true);
        }
      },
      lock: signOut,
      signOut,
    }),
    [adminError, authenticated, configured, lockOpen, ready, setPreview, signOut, unlocked],
  );

  const suggestionsValue = useMemo<SuggestionsContextValue>(
    () => ({
      suggestions,
      loading: suggestionsLoading,
      error: suggestionsError,
      reload: reloadSuggestions,
      addLocal: addLocalSuggestion,
      markDismissedLocal,
      removeLocal: removeLocalSuggestion,
    }),
    [suggestions, suggestionsLoading, suggestionsError, reloadSuggestions, addLocalSuggestion, markDismissedLocal, removeLocalSuggestion],
  );

  return (
    <AdminContext.Provider value={admin}>
      <MoviesContext.Provider value={{ movies, error, reload }}>
        <SuggestionsContext.Provider value={suggestionsValue}>{children}</SuggestionsContext.Provider>
      </MoviesContext.Provider>
    </AdminContext.Provider>
  );
}

export function useMovies(): MoviesContextValue {
  const value = useContext(MoviesContext);
  if (!value) throw new Error("Movies state is missing.");
  return value;
}

export function useSuggestions(): SuggestionsContextValue {
  const value = useContext(SuggestionsContext);
  if (!value) throw new Error("Suggestions state is missing.");
  return value;
}

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error("Admin state is missing.");
  return value;
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getSession } from '../api/session';
import type { Language, Session } from '../types';

const SESSION_KEY = 'jf_session_id';
const LANG_KEY = 'jf_language';

interface SessionContextValue {
  session: Session | null;
  language: Language;
  restoring: boolean;
  setLanguage: (l: Language) => void;
  setSession: (s: Session | null) => void;
  patchSession: (patch: Partial<Session>) => void;
  reset: () => void;
}

const Ctx = createContext<SessionContextValue | null>(null);

function readLang(): Language {
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (v === 'en' || v === 'hi' || v === 'mr') return v;
  } catch { /* storage may be blocked */ }
  return 'en';
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<Session | null>(null);
  const [language, setLang] = useState<Language>(readLang);
  const [restoring, setRestoring] = useState<boolean>(() => {
    try { return !!sessionStorage.getItem(SESSION_KEY); } catch { return false; }
  });

  const setLanguage = useCallback((l: Language) => {
    setLang(l);
    try { localStorage.setItem(LANG_KEY, l); } catch { /* ignore */ }
    document.documentElement.lang = l;
  }, []);

  const setSession = useCallback((s: Session | null) => {
    setSessionState(s);
    try {
      if (s) sessionStorage.setItem(SESSION_KEY, s.sessionId);
      else sessionStorage.removeItem(SESSION_KEY);
    } catch { /* ignore */ }
  }, []);

  const patchSession = useCallback((patch: Partial<Session>) => {
    setSessionState((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const reset = useCallback(() => setSession(null), [setSession]);

  // Restore after a page refresh using endpoint 4.
  useEffect(() => {
    document.documentElement.lang = language;
    let id: string | null = null;
    try { id = sessionStorage.getItem(SESSION_KEY); } catch { /* ignore */ }
    if (!id) return;
    let cancelled = false;
    getSession(id)
      .then((s) => { if (!cancelled) setSessionState(s); })
      .catch(() => { try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ } })
      .finally(() => { if (!cancelled) setRestoring(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo(
    () => ({ session, language, restoring, setLanguage, setSession, patchSession, reset }),
    [session, language, restoring, setLanguage, setSession, patchSession, reset],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSessionContext(): SessionContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSessionContext must be used inside <SessionProvider>');
  return v;
}

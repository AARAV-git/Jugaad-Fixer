import { useCallback } from 'react';
import en from './en.json';
import hi from './hi.json';
import mr from './mr.json';
import { useSessionContext } from '../context/SessionContext';
import { ApiError } from '../api/client';
import type { Language } from '../types';

type Dict = Record<string, string>;
const dictionaries: Record<Language, Dict> = { en, hi, mr };

export const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'mr', label: 'मराठी' },
];

export function translate(lang: Language, key: string): string {
  return dictionaries[lang][key] ?? dictionaries.en[key] ?? key;
}

/** UI text only. The AI's answers are already translated by the backend. */
export function useT() {
  const { language } = useSessionContext();
  const t = useCallback((key: string) => translate(language, key), [language]);
  const errorText = useCallback(
    (e: unknown): string => {
      const code = e instanceof ApiError ? e.code : '';
      const k = `error.${code}`;
      const msg = dictionaries[language][k] ?? dictionaries.en[k];
      return msg ?? (e instanceof ApiError && e.message ? e.message : translate(language, 'error.generic'));
    },
    [language],
  );
  return { t, errorText, language };
}

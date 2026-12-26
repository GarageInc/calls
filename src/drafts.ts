import { useState } from 'react';
import { readLocal, writeLocal } from './storage';

export const DRAFTS_KEY = 'calls-drafts';

export type DraftMap = Record<string, unknown>;

function loadDrafts(): DraftMap {
  try {
    const raw = readLocal(DRAFTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as DraftMap) : {};
  } catch {
    return {};
  }
}

export function readDraft<T>(key: string, fallback: T): T {
  const drafts = loadDrafts();
  return key in drafts ? (drafts[key] as T) : fallback;
}

export function writeDraft(key: string, value: unknown) {
  const next = { ...loadDrafts(), [key]: value };
  return writeLocal(DRAFTS_KEY, JSON.stringify(next));
}

export function rememberedName() {
  return readDraft('name', '') || readLocal('calls-name') || '';
}

export function rememberName(value: string) {
  writeDraft('name', value);
  writeLocal('calls-name', value);
}

export function useDraft<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => readDraft(key, fallback));
  const setDraft = (next: T | ((current: T) => T)) => {
    setValue((current) => {
      const resolved = typeof next === 'function' ? (next as (item: T) => T)(current) : next;
      writeDraft(key, resolved);
      return resolved;
    });
  };
  return [value, setDraft] as const;
}

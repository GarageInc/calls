import { describe, expect, it } from 'vitest';
import { DRAFTS_KEY, readDraft, rememberName, rememberedName, writeDraft } from './drafts';

describe('черновики браузера', () => {
  it('пишет поле и читает его обратно', () => {
    expect(writeDraft('callRoom', 'CallDesk-room1')).toBe(true);
    expect(readDraft('callRoom', '')).toBe('CallDesk-room1');
    expect(localStorage.getItem(DRAFTS_KEY)).toContain('CallDesk-room1');
  });

  it('запоминает имя для следующего открытия', () => {
    rememberName('Анна');
    expect(rememberedName()).toBe('Анна');
    expect(localStorage.getItem('calls-name')).toBe('Анна');
  });
});

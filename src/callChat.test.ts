import { describe, expect, it } from 'vitest';
import { isMsgPacket, makeOutgoingMessage, mergeMessages } from './callChat';

describe('чат звонка', () => {
  it('принимает живое сообщение и режет чужой мусор', () => {
    expect(
      isMsgPacket({
        kind: 'msg',
        message: { id: 'abc123', name: 'Анна', text: 'Привет', at: Date.now() },
      }),
    ).toBe(true);
    expect(isMsgPacket({ kind: 'msg', message: { id: '', name: 'Анна', text: 'Привет', at: Date.now() } })).toBe(false);
    expect(isMsgPacket({ kind: 'hello', name: 'Анна' })).toBe(false);
  });

  it('держит сообщение своим только у отправителя', () => {
    const mine = makeOutgoingMessage('Анна', 'Привет');
    const merged = mergeMessages([], [mine, { ...mine, mine: false }]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.mine).toBe(true);
    expect(merged[0]?.text).toBe('Привет');
  });
});

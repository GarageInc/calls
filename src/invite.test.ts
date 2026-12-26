import { describe, expect, it } from 'vitest';
import { inviteLink, makeRoomCode, roomFromInput } from './invite';
import { isCallRoom } from './rooms';

describe('ссылка звонка', () => {
  it('создаёт код комнаты CallDesk', () => {
    const room = makeRoomCode();
    expect(isCallRoom(room)).toBe(true);
  });

  it('кладёт код в ссылку', () => {
    expect(inviteLink('CallDesk-abc12xyz')).toContain('room=CallDesk-abc12xyz');
  });

  it('достаёт код из ссылки или оставляет сам код', () => {
    expect(roomFromInput('https://zvonki.pages.dev/?room=CallDesk-abc12xyz')).toBe('CallDesk-abc12xyz');
    expect(roomFromInput('zvonki.pages.dev/?room=CallDesk-abc12xyz')).toBe('CallDesk-abc12xyz');
    expect(roomFromInput('CallDesk-abc12xyz')).toBe('CallDesk-abc12xyz');
  });
});

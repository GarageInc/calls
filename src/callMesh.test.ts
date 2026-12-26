import { describe, expect, it } from 'vitest';
import { callLiveStatus, canAcceptGuest, isFullPacket, isRosterPacket, shouldCallPeer } from './callMesh';

describe('групповой звонок', () => {
  it('шестой человек ещё входит, седьмой уже нет', () => {
    expect(canAcceptGuest(4)).toBe(true);
    expect(canAcceptGuest(5)).toBe(false);
  });

  it('гость звонит хозяину, между гостями звонит меньший id', () => {
    expect(shouldCallPeer('guest-b', 'CallDesk-abc12', 'CallDesk-abc12')).toBe(true);
    expect(shouldCallPeer('CallDesk-abc12', 'guest-b', 'CallDesk-abc12')).toBe(false);
    expect(shouldCallPeer('aaa', 'bbb', 'CallDesk-abc12')).toBe(true);
    expect(shouldCallPeer('bbb', 'aaa', 'CallDesk-abc12')).toBe(false);
  });

  it('принимает список участников и отказ полной комнаты', () => {
    expect(isRosterPacket({ kind: 'roster', peers: [{ id: 'guest-aaaa', name: 'Анна' }] })).toBe(true);
    expect(isRosterPacket({ kind: 'roster', peers: [{ id: 'x', name: 'Анна' }] })).toBe(false);
    expect(isFullPacket({ kind: 'full' })).toBe(true);
    expect(callLiveStatus(0, 'Ждём собеседника')).toBe('Ждём собеседника');
    expect(callLiveStatus(2, 'Ждём собеседника')).toBe('На звонке 3 человека.');
  });
});

import { desk } from './config';

export function makeRoomCode() {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes, (byte) => byte.toString(36).padStart(2, '0')).join('').slice(0, 8);
  return `${desk.roomPrefix}-${token}`;
}

export function roomFromLocation() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') ?? '').trim();
}

export function roomFromInput(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    const room = (url.searchParams.get('room') ?? '').trim();
    if (room) return room;
  } catch {
    /* not a full URL */
  }
  const match = trimmed.match(/CallDesk-[A-Za-z0-9_-]+/);
  return match ? match[0] : trimmed;
}

export function inviteLink(room: string) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', room);
  return url.toString();
}

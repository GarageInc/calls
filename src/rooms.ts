import { desk } from './config';

const ROOM_TOKEN = '[A-Za-z0-9_-]+';

export function isCallRoom(room: string) {
  return new RegExp(`^${desk.roomPrefix}-${ROOM_TOKEN}$`).test(room) && room.length >= 12 && room.length <= 64;
}

import type { MsgPacket } from './callChat';
import { desk } from './config';

export const CALL_MAX_PEOPLE = desk.maxPeople;

export type CallRosterPeer = {
  id: string;
  name: string;
};

export type RosterPacket = {
  kind: 'roster';
  peers: CallRosterPeer[];
};

export type FullPacket = {
  kind: 'full';
};

export type HelloPacket = { kind: 'hello'; name: string };

export type CallPacket = HelloPacket | RosterPacket | FullPacket | MsgPacket;

export function canAcceptGuest(remoteCount: number) {
  return remoteCount + 1 < CALL_MAX_PEOPLE;
}

export function shouldCallPeer(selfId: string, otherId: string, hostId: string) {
  if (!selfId || !otherId || selfId === otherId) return false;
  if (otherId === hostId) return selfId !== hostId;
  if (selfId === hostId) return false;
  return selfId < otherId;
}

export function isCallName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 40;
}

export function isHelloPacket(value: unknown): value is HelloPacket {
  if (!value || typeof value !== 'object') return false;
  const packet = value as HelloPacket;
  return packet.kind === 'hello' && isCallName(packet.name);
}

export function isRosterPacket(value: unknown): value is RosterPacket {
  if (!value || typeof value !== 'object') return false;
  const packet = value as RosterPacket;
  if (packet.kind !== 'roster' || !Array.isArray(packet.peers)) return false;
  return packet.peers.every(
    (peer) =>
      peer &&
      typeof peer === 'object' &&
      typeof peer.id === 'string' &&
      peer.id.length >= 4 &&
      peer.id.length <= 64 &&
      isCallName(peer.name),
  );
}

export function isFullPacket(value: unknown): value is FullPacket {
  return Boolean(value && typeof value === 'object' && (value as FullPacket).kind === 'full');
}

function peopleLabel(count: number) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} человек`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} человека`;
  return `${count} человек`;
}

export function callLiveStatus(remoteCount: number, waiting: string) {
  if (remoteCount <= 0) return waiting;
  if (remoteCount === 1) return 'Собеседник на связи.';
  return `На звонке ${peopleLabel(remoteCount + 1)}.`;
}

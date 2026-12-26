export const CHAT_TEXT_LIMIT = 2000;
export const CHAT_NAME_LIMIT = 40;

export type CallChatMessage = {
  id: string;
  name: string;
  text: string;
  at: number;
  mine?: boolean;
};

export type CallChatPublic = {
  id: string;
  name: string;
  text: string;
  at: number;
};

export type MsgPacket = {
  kind: 'msg';
  message: CallChatPublic;
};

export function clipChatName(value: string) {
  return value.trim().slice(0, CHAT_NAME_LIMIT);
}

export function isFiniteTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 1e15;
}

export function isCallChatMessage(value: unknown): value is CallChatPublic {
  if (!value || typeof value !== 'object') return false;
  const item = value as CallChatPublic;
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    item.id.length <= 64 &&
    typeof item.name === 'string' &&
    item.name.length <= CHAT_NAME_LIMIT &&
    typeof item.text === 'string' &&
    isFiniteTime(item.at) &&
    item.text.trim().length > 0 &&
    item.text.length <= CHAT_TEXT_LIMIT
  );
}

export function isMsgPacket(value: unknown): value is MsgPacket {
  if (!value || typeof value !== 'object') return false;
  const packet = value as MsgPacket;
  return packet.kind === 'msg' && isCallChatMessage(packet.message);
}

export function publicMessage(message: CallChatMessage): CallChatPublic {
  return { id: message.id, name: message.name, text: message.text, at: message.at };
}

export function mergeMessages(current: CallChatMessage[], incoming: CallChatMessage[]) {
  const map = new Map<string, CallChatMessage>();
  for (const item of [...current, ...incoming]) {
    if (!isCallChatMessage(item)) continue;
    const prev = map.get(item.id);
    map.set(item.id, { ...publicMessage(item), mine: Boolean(prev?.mine || item.mine) });
  }
  return [...map.values()].sort((a, b) => a.at - b.at).slice(-200);
}

export function makeMessageId() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function makeOutgoingMessage(name: string, text: string): CallChatMessage {
  return {
    id: makeMessageId(),
    name: clipChatName(name) || 'Гость',
    text: text.slice(0, CHAT_TEXT_LIMIT),
    at: Date.now(),
    mine: true,
  };
}

export function formatTime(at: number) {
  if (!isFiniteTime(at)) return '';
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

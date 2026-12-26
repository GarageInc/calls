import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CallJoining, CallLobby, CallStage, type CallRole, type RemoteTile } from './CallViews';
import { useCompact } from './compact';
import {
  makeOutgoingMessage,
  mergeMessages,
  publicMessage,
  isMsgPacket,
  type CallChatMessage,
  type CallChatPublic,
} from './callChat';
import {
  callLiveStatus,
  canAcceptGuest,
  isFullPacket,
  isHelloPacket,
  isRosterPacket,
  shouldCallPeer,
  type CallPacket,
  type CallRosterPeer,
} from './callMesh';
import { copyText } from './clipboard';
import { inviteLink, makeRoomCode, roomFromInput, roomFromLocation } from './invite';
import {
  attachStream,
  createPeer,
  existingDataConnection,
  isCameraError,
  isUnavailableId,
  openCamera,
  peerErrorText,
  reconnectPeer,
  replaceCameraTrack,
  replacePeerVideo,
  sleep,
  stopStream,
  waitForPeer,
  watchIce,
  type CameraFacing,
  type DataConnection,
  type MediaConnection,
  type Peer,
} from './p2p';
import { isCallRoom } from './rooms';
import { readDraft, rememberName, rememberedName, writeDraft } from './drafts';
import { readSession, writeSession } from './storage';

export function CallPanel({
  invite = false,
  embedded = false,
  onCallState,
  onLeave,
}: {
  invite?: boolean;
  embedded?: boolean;
  onCallState?: (active: boolean) => void;
  onLeave?: () => void;
}) {
  const compact = useCompact();
  const invited = roomFromLocation();
  const storedRole = readSession('calls-role');
  const storedRoom = readSession('calls-room');
  const restoredRole =
    invited && storedRoom === invited && (storedRole === 'host' || storedRole === 'guest') ? storedRole : null;
  const savedRole = readDraft<CallRole | ''>('callRole', '');
  const [role, setRoleState] = useState<CallRole>(
    invite && restoredRole !== 'host'
      ? 'guest'
      : (restoredRole ?? (invite ? 'guest' : savedRole === 'guest' || savedRole === 'host' ? savedRole : 'host')),
  );
  const [name, setNameState] = useState(() => rememberedName());
  const [room, setRoomState] = useState(() => roomFromInput(invited || readDraft('callRoom', '')));
  const setRole = (value: CallRole) => {
    if (value !== roleRef.current && preview) {
      stopStream(localRef.current);
      localRef.current = null;
      setLocalStream(null);
      setPreview(false);
      setStatus('');
    }
    setRoleState(value);
    if (!invite) writeDraft('callRole', value);
  };
  const setName = (value: string) => {
    setNameState(value);
    rememberName(value);
  };
  const setRoom = (value: string) => {
    const parsed = roomFromInput(value);
    const next = isCallRoom(parsed) ? parsed : value;
    setRoomState(next);
    if (!invited) writeDraft('callRoom', isCallRoom(parsed) ? parsed : value.trim());
  };
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState(false);
  const [facing, setFacing] = useState<CameraFacing>('user');
  const [inCall, setInCall] = useState(false);
  const [joining, setJoining] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remotes, setRemotes] = useState<RemoteTile[]>([]);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<CallChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState('');

  const localVideo = useRef<HTMLVideoElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const peerRef = useRef<Peer | null>(null);
  const callsRef = useRef(new Map<string, MediaConnection>());
  const connsRef = useRef(new Map<string, DataConnection>());
  const remotesRef = useRef<RemoteTile[]>([]);
  const namesRef = useRef(new Map<string, string>());
  const rosterRef = useRef<CallRosterPeer[]>([]);
  const iceStopsRef = useRef(new Map<string, () => void>());
  const iceTimersRef = useRef(new Map<string, number>());
  const meshRetryRef = useRef(0);
  const localRef = useRef<MediaStream | null>(null);
  const retryRef = useRef(0);
  const dataRetryRef = useRef(0);
  const signalTimerRef = useRef(0);
  const iceTimerRef = useRef(0);
  const watchTimerRef = useRef(0);
  const unwatchIceRef = useRef<(() => void) | null>(null);
  const connectedRef = useRef(false);
  const hadMediaRef = useRef(false);
  const droppedRef = useRef(false);
  const roleRef = useRef(role);
  const roomRef = useRef(room);
  const nameRef = useRef(name);
  const inCallRef = useRef(false);
  const dialingRef = useRef(false);
  const dataDialingRef = useRef(false);
  const startingRef = useRef(false);
  const recreatingRef = useRef(false);
  const aliveRef = useRef(true);
  const fullRef = useRef(false);
  const boundDataRef = useRef(new WeakSet<DataConnection>());
  const boundCallsRef = useRef(new WeakSet<MediaConnection>());
  const messagesRef = useRef<CallChatMessage[]>([]);
  const pendingChatRef = useRef<CallChatPublic[]>([]);

  roleRef.current = role;
  roomRef.current = room;
  nameRef.current = name;
  inCallRef.current = inCall;

  useEffect(() => {
    onCallState?.(inCall);
  }, [inCall, onCallState]);

  useEffect(() => {
    attachStream(localVideo.current, localStream);
  }, [localStream, inCall, preview]);

  useEffect(() => {
    remotesRef.current = remotes;
  }, [remotes]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, chatOpen, inCall]);

  const showMessages = (next: CallChatMessage[]) => {
    messagesRef.current = next;
    setMessages(next);
  };

  const rememberChat = (incoming: CallChatMessage[]) => {
    showMessages(mergeMessages(messagesRef.current, incoming));
  };

  const hasOpenData = () => [...connsRef.current.values()].some((conn) => conn.open);

  const flushPendingChat = () => {
    if (!hasOpenData()) return;
    const pending = pendingChatRef.current;
    pendingChatRef.current = [];
    for (const message of pending) sendPacket({ kind: 'msg', message });
  };

  const takeIncomingChat = (peerId: string, packet: CallPacket) => {
    if (!isMsgPacket(packet)) return;
    const known = namesRef.current.get(peerId)?.trim();
    const message = {
      ...publicMessage(packet.message),
      name: known || packet.message.name.trim() || 'Собеседник',
    };
    if (!namesRef.current.has(peerId) && message.name) {
      namesRef.current.set(peerId, message.name);
      upsertRemote(peerId, { name: message.name });
    }
    rememberChat([message]);
    setChatOpen(true);
    if (roleRef.current === 'host') sendPacket({ kind: 'msg', message: publicMessage(message) }, peerId);
  };

  const stopWatch = (peerId?: string) => {
    if (peerId) {
      window.clearTimeout(iceTimersRef.current.get(peerId));
      iceTimersRef.current.delete(peerId);
      iceStopsRef.current.get(peerId)?.();
      iceStopsRef.current.delete(peerId);
      return;
    }
    window.clearTimeout(iceTimerRef.current);
    unwatchIceRef.current?.();
    unwatchIceRef.current = null;
    for (const stop of iceStopsRef.current.values()) stop();
    iceStopsRef.current.clear();
    for (const timer of iceTimersRef.current.values()) window.clearTimeout(timer);
    iceTimersRef.current.clear();
  };

  const sendPacket = (packet: CallPacket, exceptPeer?: string) => {
    for (const [peerId, conn] of connsRef.current) {
      if (exceptPeer && peerId === exceptPeer) continue;
      if (conn.open) conn.send(packet);
    }
  };

  const hostId = () => roomRef.current.trim();
  const selfId = () => peerRef.current?.id || '';

  const publishRemotes = () => {
    setRemotes(remotesRef.current.map((item) => ({ ...item })));
  };

  const upsertRemote = (id: string, patch: Partial<RemoteTile>) => {
    const current = remotesRef.current;
    const index = current.findIndex((item) => item.id === id);
    const next: RemoteTile = {
      id,
      name: patch.name ?? current[index]?.name ?? namesRef.current.get(id) ?? 'Собеседник',
      stream: patch.stream === undefined ? (current[index]?.stream ?? null) : patch.stream,
    };
    remotesRef.current = index >= 0 ? current.map((item, at) => (at === index ? next : item)) : [...current, next];
    publishRemotes();
  };

  const removeRemote = (id: string) => {
    remotesRef.current = remotesRef.current.filter((item) => item.id !== id);
    namesRef.current.delete(id);
    publishRemotes();
  };

  const rosterNow = (): CallRosterPeer[] => {
    const me = { id: selfId(), name: nameRef.current.trim() || 'Гость' };
    const others = remotesRef.current.map((item) => ({
      id: item.id,
      name: item.name.trim() || namesRef.current.get(item.id) || 'Собеседник',
    }));
    return [me, ...others.filter((item) => item.id !== me.id)];
  };

  const sendRoster = () => {
    if (roleRef.current !== 'host') return;
    const peers = rosterNow();
    rosterRef.current = peers;
    sendPacket({ kind: 'roster', peers });
  };

  const refreshLiveStatus = () => {
    const count = remotesRef.current.filter((item) => item.stream).length;
    connectedRef.current = count > 0;
    if (count > 0) hadMediaRef.current = true;
    setStatus(callLiveStatus(count, roleRef.current === 'host' ? 'Ждём собеседника' : 'Ждём хозяина звонка'));
  };

  const hasRemoteStream = (peerId: string) => remotesRef.current.some((item) => item.id === peerId && item.stream);

  const takeRemoteStream = (call: MediaConnection) => {
    const remote = call.remoteStream;
    if (!remote || !inCallRef.current) return false;
    if (callsRef.current.get(call.peer) !== call) return false;
    if (hasRemoteStream(call.peer) && remotesRef.current.some((item) => item.id === call.peer && item.stream === remote)) {
      return true;
    }
    hadMediaRef.current = true;
    droppedRef.current = false;
    dialingRef.current = false;
    window.clearTimeout(retryRef.current);
    window.clearTimeout(watchTimerRef.current);
    upsertRemote(call.peer, { stream: remote, name: namesRef.current.get(call.peer) });
    refreshLiveStatus();
    sendPacket({ kind: 'hello', name: nameRef.current.trim() || 'Гость' });
    sendRoster();
    return true;
  };

  const meshCall = (otherId: string) => {
    const peer = peerRef.current;
    const stream = localRef.current;
    if (!peer || !stream || !inCallRef.current || !otherId) return;
    if (!shouldCallPeer(selfId(), otherId, hostId())) return;
    if (hasRemoteStream(otherId)) return;
    const pending = callsRef.current.get(otherId);
    if (pending) {
      takeRemoteStream(pending);
      return;
    }
    const call = peer.call(otherId, stream);
    bindCall(call);
  };

  const retryMissingMesh = () => {
    window.clearTimeout(meshRetryRef.current);
    meshRetryRef.current = window.setTimeout(() => {
      if (!inCallRef.current) return;
      for (const item of rosterRef.current) {
        if (item.id === selfId() || item.id === hostId()) continue;
        const pending = callsRef.current.get(item.id);
        if (pending && takeRemoteStream(pending)) continue;
        if (hasRemoteStream(item.id)) continue;
        if (!shouldCallPeer(selfId(), item.id, hostId())) continue;
        if (pending) continue;
        meshCall(item.id);
      }
    }, 2500);
  };

  const meshFromRoster = (peers: CallRosterPeer[]) => {
    rosterRef.current = peers;
    for (const item of peers) {
      if (item.id === selfId()) continue;
      namesRef.current.set(item.id, item.name);
      if (remotesRef.current.some((remote) => remote.id === item.id)) {
        upsertRemote(item.id, { name: item.name });
      }
      meshCall(item.id);
    }
    retryMissingMesh();
  };

  const bindData = (conn: DataConnection) => {
    const peerId = conn.peer;
    const prev = connsRef.current.get(peerId);
    if (prev && prev !== conn && prev.open) prev.close();
    if (boundDataRef.current.has(conn)) {
      connsRef.current.set(peerId, conn);
      return;
    }
    boundDataRef.current.add(conn);
    connsRef.current.set(peerId, conn);
    dataDialingRef.current = true;
    conn.on('open', () => {
      if (connsRef.current.get(peerId) !== conn) return;
      dataDialingRef.current = false;
      window.clearTimeout(dataRetryRef.current);
      conn.send({ kind: 'hello', name: nameRef.current.trim() || 'Гость' });
      if (roleRef.current === 'host') sendRoster();
      flushPendingChat();
    });
    conn.on('data', (raw) => {
      const packet = raw as CallPacket;
      if (!packet || typeof packet !== 'object') return;
      if (isFullPacket(packet)) {
        fullRef.current = true;
        setStatus('На звонке уже 6 человек. Подождите и попробуйте снова.');
        return;
      }
      if (isRosterPacket(packet)) {
        meshFromRoster(packet.peers);
        return;
      }
      if (isHelloPacket(packet)) {
        namesRef.current.set(peerId, packet.name.trim());
        upsertRemote(peerId, { name: packet.name.trim() });
        sendRoster();
        return;
      }
      takeIncomingChat(peerId, packet);
    });
    conn.on('close', () => {
      if (connsRef.current.get(peerId) !== conn) return;
      connsRef.current.delete(peerId);
      dataDialingRef.current = false;
      if (!inCallRef.current || roleRef.current !== 'guest' || peerId !== hostId()) return;
      window.clearTimeout(dataRetryRef.current);
      dataRetryRef.current = window.setTimeout(() => {
        if (!connsRef.current.get(hostId())?.open) connectData(roomRef.current.trim());
      }, 1200);
    });
  };

  const connectData = (roomName: string) => {
    const peer = peerRef.current;
    if (!peer || !inCallRef.current || roleRef.current !== 'guest' || !roomName) return;
    if (connsRef.current.get(roomName)?.open) return;
    const existing = existingDataConnection(peer, roomName);
    if (existing) {
      bindData(existing);
      return;
    }
    window.clearTimeout(dataRetryRef.current);
    const pending = connsRef.current.get(roomName);
    if (dataDialingRef.current && pending && !pending.open) {
      dataRetryRef.current = window.setTimeout(() => {
        if (connsRef.current.get(roomName)?.open) return;
        dataDialingRef.current = false;
        connsRef.current.delete(roomName);
        pending.close();
        connectData(roomName);
      }, 8000);
      return;
    }
    dataDialingRef.current = true;
    const conn = peer.connect(roomName, { reliable: true });
    bindData(conn);
    dataRetryRef.current = window.setTimeout(() => {
      if (!connsRef.current.get(roomName)?.open) connectData(roomName);
    }, 8000);
  };

  const handleMediaDrop = (peerId: string) => {
    if (!inCallRef.current || !aliveRef.current || !localRef.current) return;
    const hadThis = remotesRef.current.some((item) => item.id === peerId && item.stream);
    removeRemote(peerId);
    const stillLive = remotesRef.current.some((item) => item.stream);
    if (hadThis && !stillLive) {
      droppedRef.current = true;
      connectedRef.current = false;
      dialingRef.current = false;
      setStatus('Связь восстанавливается');
    } else if (!stillLive) {
      connectedRef.current = false;
      dialingRef.current = false;
    } else {
      refreshLiveStatus();
    }
    window.clearTimeout(retryRef.current);
    retryRef.current = window.setTimeout(() => {
      if (!inCallRef.current) return;
      if (peerId === hostId() || roleRef.current === 'host') recoverMedia();
      else meshFromRoster(rosterRef.current);
    }, 1200);
  };

  const bindCall = (call: MediaConnection) => {
    const peerId = call.peer;
    const prev = callsRef.current.get(peerId);
    callsRef.current.set(peerId, call);
    if (prev && prev !== call) {
      stopWatch(peerId);
      prev.close();
    }
    upsertRemote(peerId, { name: namesRef.current.get(peerId) });
    dialingRef.current = true;
    if (!boundCallsRef.current.has(call)) {
      boundCallsRef.current.add(call);
      stopWatch(peerId);
      iceStopsRef.current.set(
        peerId,
        watchIce(call, () => {
          if (callsRef.current.get(peerId) !== call || !inCallRef.current) return;
          window.clearTimeout(iceTimersRef.current.get(peerId));
          iceTimersRef.current.set(
            peerId,
            window.setTimeout(() => {
              if (callsRef.current.get(peerId) !== call || !inCallRef.current) return;
              const ice = call.peerConnection?.iceConnectionState;
              const conn = call.peerConnection?.connectionState;
              if (ice === 'connected' || ice === 'completed' || conn === 'connected') return;
              call.close();
              handleMediaDrop(peerId);
            }, 1600),
          );
        }),
      );
      call.on('stream', (stream) => {
        if (callsRef.current.get(peerId) !== call) return;
        takeRemoteStream(call);
        if (!hasRemoteStream(peerId) && stream) {
          upsertRemote(peerId, { stream, name: namesRef.current.get(peerId) });
          refreshLiveStatus();
        }
      });
      call.on('close', () => {
        if (callsRef.current.get(peerId) !== call) return;
        callsRef.current.delete(peerId);
        stopWatch(peerId);
        removeRemote(peerId);
        handleMediaDrop(peerId);
      });
      call.on('error', () => {
        if (callsRef.current.get(peerId) !== call) return;
        handleMediaDrop(peerId);
      });
    }
    takeRemoteStream(call);
  };

  const dialHost = (roomName: string) => {
    const peer = peerRef.current;
    const stream = localRef.current;
    if (!peer || !stream || !inCallRef.current || fullRef.current) return;
    if (callsRef.current.get(roomName) && remotesRef.current.some((item) => item.id === roomName && item.stream)) return;
    window.clearTimeout(retryRef.current);
    const pending = callsRef.current.get(roomName);
    if (dialingRef.current && pending) {
      retryRef.current = window.setTimeout(() => {
        if (remotesRef.current.some((item) => item.id === roomName && item.stream)) return;
        dialingRef.current = false;
        callsRef.current.delete(roomName);
        stopWatch(roomName);
        pending.close();
        dialHost(roomName);
      }, 8000);
      return;
    }
    dialingRef.current = true;
    const call = peer.call(roomName, stream);
    bindCall(call);
    if (!hadMediaRef.current) setStatus('Звоним...');
    else setStatus('Связь восстанавливается');
    retryRef.current = window.setTimeout(() => {
      if (!remotesRef.current.some((item) => item.id === roomName && item.stream)) dialHost(roomName);
    }, 8000);
  };

  const recoverMedia = () => {
    if (!inCallRef.current || !localRef.current) return;
    const roomName = roomRef.current.trim();
    if (roleRef.current === 'guest') {
      if (!remotesRef.current.some((item) => item.id === roomName && item.stream)) {
        dialHost(roomName);
        connectData(roomName);
      }
      meshFromRoster(rosterRef.current);
      return;
    }
    refreshLiveStatus();
  };

  const occupyHost = async (roomName: string) => {
    const started = Date.now();
    let attempt = 0;
    let lastError: unknown;
    while (aliveRef.current && inCallRef.current && Date.now() - started < 20000) {
      attempt += 1;
      const peer = await createPeer(roomName);
      try {
        await waitForPeer(peer);
        return peer;
      } catch (error) {
        lastError = error;
        peer.destroy();
        if (!isUnavailableId(error)) throw error;
        setStatus('Комната ещё занята. Открываем ту же комнату снова...');
        await sleep(Math.min(500 * attempt, 2500));
      }
    }
    throw lastError ?? new Error('unavailable-id');
  };

  const bindPeer = (peer: Peer) => {
    peer.on('call', (incoming) => {
      const stream = localRef.current;
      if (!stream || !inCallRef.current || peerRef.current !== peer) {
        incoming.close();
        return;
      }
      if (roleRef.current === 'host' && !callsRef.current.has(incoming.peer) && !canAcceptGuest(callsRef.current.size)) {
        const data = connsRef.current.get(incoming.peer);
        if (data?.open) data.send({ kind: 'full' });
        incoming.close();
        return;
      }
      const pending = callsRef.current.get(incoming.peer);
      if (pending && pending !== incoming) {
        if (pending.remoteStream || hasRemoteStream(incoming.peer)) {
          takeRemoteStream(pending);
          incoming.close();
          return;
        }
        if (shouldCallPeer(selfId(), incoming.peer, hostId())) {
          incoming.close();
          return;
        }
      }
      bindCall(incoming);
      incoming.answer(stream);
    });
    peer.on('connection', (conn) => {
      if (!inCallRef.current || peerRef.current !== peer) {
        conn.close();
        return;
      }
      if (roleRef.current === 'host' && !connsRef.current.has(conn.peer) && !canAcceptGuest(connsRef.current.size)) {
        const refuse = () => {
          conn.send({ kind: 'full' });
          conn.close();
        };
        if (conn.open) refuse();
        else conn.on('open', refuse);
        return;
      }
      bindData(conn);
    });
    peer.on('disconnected', () => {
      if (!inCallRef.current || peerRef.current !== peer) return;
      setStatus('Связь восстанавливается');
      const ok = reconnectPeer(peer);
      window.clearTimeout(signalTimerRef.current);
      signalTimerRef.current = window.setTimeout(() => {
        if (!inCallRef.current || peerRef.current !== peer) return;
        if (peer.disconnected || peer.destroyed) void recreatePeer();
      }, ok ? 4000 : 400);
    });
    peer.on('error', (error) => {
      if (!inCallRef.current || peerRef.current !== peer) return;
      const text = peerErrorText(error, 'Связь восстанавливается');
      if (text === 'Собеседник ещё не в комнате.') {
        if (roleRef.current === 'guest' && !connectedRef.current) {
          setStatus(hadMediaRef.current ? 'Связь восстанавливается' : 'Ждём хозяина звонка');
        }
        return;
      }
      if (isUnavailableId(error)) {
        void recreatePeer();
        return;
      }
      if (!connectedRef.current) setStatus(text);
    });
    peer.on('close', () => {
      if (!inCallRef.current || peerRef.current !== peer) return;
      void recreatePeer();
    });
  };

  const recreatePeer = async () => {
    if (recreatingRef.current || !inCallRef.current || !aliveRef.current) return;
    recreatingRef.current = true;
    setStatus('Связь восстанавливается');
    try {
      const old = peerRef.current;
      peerRef.current = null;
      for (const conn of connsRef.current.values()) conn.close();
      connsRef.current.clear();
      for (const call of callsRef.current.values()) call.close();
      callsRef.current.clear();
      stopWatch();
      old?.destroy();
      connectedRef.current = false;
      dialingRef.current = false;
      dataDialingRef.current = false;
      remotesRef.current = [];
      setRemotes([]);
      if (hadMediaRef.current) droppedRef.current = true;

      const roomName = roomRef.current.trim();
      if (roleRef.current === 'host') {
        const peer = await occupyHost(roomName);
        if (!aliveRef.current || !inCallRef.current) {
          peer.destroy();
          return;
        }
        peerRef.current = peer;
        bindPeer(peer);
        if (!connectedRef.current) {
          setStatus(hadMediaRef.current ? 'Связь восстанавливается' : 'Ждём собеседника');
        }
        sendRoster();
        window.clearTimeout(retryRef.current);
        retryRef.current = window.setTimeout(() => recoverMedia(), 800);
        return;
      }

      const peer = await createPeer();
      peerRef.current = peer;
      bindPeer(peer);
      await waitForPeer(peer);
      if (!aliveRef.current || !inCallRef.current) {
        peer.destroy();
        return;
      }
      connectData(roomName);
      dialHost(roomName);
      meshFromRoster(rosterRef.current);
    } catch {
      setStatus('Связь не восстановилась. Проверьте интернет и войдите снова.');
    } finally {
      recreatingRef.current = false;
    }
  };

  const releaseCall = (endedText: string, updateUi = true) => {
    window.clearTimeout(retryRef.current);
    window.clearTimeout(dataRetryRef.current);
    window.clearTimeout(meshRetryRef.current);
    window.clearTimeout(signalTimerRef.current);
    window.clearTimeout(iceTimerRef.current);
    window.clearTimeout(watchTimerRef.current);
    stopWatch();
    inCallRef.current = false;
    startingRef.current = false;
    recreatingRef.current = false;
    for (const call of callsRef.current.values()) call.close();
    callsRef.current.clear();
    for (const conn of connsRef.current.values()) conn.close();
    connsRef.current.clear();
    const peer = peerRef.current;
    peerRef.current = null;
    peer?.destroy();
    stopStream(localRef.current);
    localRef.current = null;
    setLocalStream(null);
    remotesRef.current = [];
    setRemotes([]);
    namesRef.current.clear();
    rosterRef.current = [];
    messagesRef.current = [];
    pendingChatRef.current = [];
    fullRef.current = false;
    connectedRef.current = false;
    hadMediaRef.current = false;
    droppedRef.current = false;
    dialingRef.current = false;
    dataDialingRef.current = false;
    if (updateUi) {
      setInCall(false);
      setJoining(false);
      setPreview(false);
      setFacing('user');
      setMicOn(true);
      setCamOn(true);
      setChatOpen(false);
      setMessages([]);
      setChatDraft('');
      setStatus(endedText);
    }
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      startingRef.current = false;
      releaseCall('Звонок завершён.', false);
    };
    // releaseCall uses refs and is safe on unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leaveCall = () => {
    releaseCall('Звонок завершён.');
    if (!invite) {
      setRoleState('host');
      writeDraft('callRole', 'host');
    }
    onLeave?.();
  };

  const preparePreview = async () => {
    const displayName = name.trim();
    const roomName = roomFromInput(room);
    if (!displayName) {
      setStatus('Напишите, как вас показать на звонке.');
      return;
    }
    if (!roomName) {
      setStatus(role === 'host' ? 'Сначала создайте звонок.' : 'Вставьте ссылку или код.');
      return;
    }
    if (!isCallRoom(roomName)) {
      setStatus('Нужна ссылка звонка или код вида CallDesk-...');
      return;
    }
    setStatus('Подключаем камеру и микрофон...');
    try {
      const stream = localRef.current ?? (await openCamera(facing));
      if (!aliveRef.current) {
        stopStream(stream);
        return;
      }
      localRef.current = stream;
      setLocalStream(stream);
      setPreview(true);
      setMicOn(true);
      setCamOn(true);
      setStatus('Камера готова. Можно войти.');
    } catch (error) {
      if (isCameraError(error)) {
        setStatus(peerErrorText(error, 'Не получилось включить камеру и микрофон.'));
        return;
      }
      setStatus(peerErrorText(error, 'Не получилось включить камеру и микрофон.'));
    }
  };

  const flipCamera = async () => {
    const stream = localRef.current;
    if (!stream) return;
    const nextFacing: CameraFacing = facing === 'user' ? 'environment' : 'user';
    try {
      const track = await replaceCameraTrack(stream, nextFacing);
      if (inCallRef.current) await replacePeerVideo([...callsRef.current.values()], track);
      setFacing(nextFacing);
      setLocalStream(stream);
      attachStream(localVideo.current, stream);
      setStatus(nextFacing === 'environment' ? 'Включена задняя камера.' : 'Включена фронтальная камера.');
    } catch (error) {
      setStatus(peerErrorText(error, 'Не получилось сменить камеру.'));
    }
  };

  const startCall = async (roomOverride?: string) => {
    const displayName = name.trim();
    const roomName = roomFromInput(roomOverride ?? room);
    if (inCallRef.current || startingRef.current) return;
    if (!displayName) {
      setStatus('Напишите, как вас показать на звонке.');
      return;
    }
    if (!roomName) {
      setStatus(role === 'host' ? 'Сначала создайте звонок.' : 'Вставьте ссылку или код.');
      return;
    }
    if (!isCallRoom(roomName)) {
      setStatus('Нужна ссылка звонка или код вида CallDesk-...');
      return;
    }
    rememberName(displayName);
    writeSession('calls-role', role);
    writeSession('calls-room', roomName);
    startingRef.current = true;
    connectedRef.current = false;
    hadMediaRef.current = false;
    droppedRef.current = false;
    dialingRef.current = false;
    dataDialingRef.current = false;
    messagesRef.current = [];
    pendingChatRef.current = [];
    setMessages([]);
    setChatDraft('');
    setChatOpen(false);
    setJoining(true);
    setStatus('Входим на звонок...');
    try {
      const stream = localRef.current ?? (await openCamera(facing));
      if (!aliveRef.current || !startingRef.current) {
        stopStream(stream);
        setJoining(false);
        return;
      }
      localRef.current = stream;
      setLocalStream(stream);
      setInCall(true);
      setJoining(false);
      inCallRef.current = true;
      const url = new URL(window.location.href);
      url.searchParams.set('room', roomName);
      window.history.replaceState(window.history.state, '', url);
      window.clearTimeout(watchTimerRef.current);
      watchTimerRef.current = window.setTimeout(() => {
        if (!connectedRef.current && inCallRef.current) {
          setStatus('Прямой звонок пока не соединился. Проверьте интернет и попробуйте снова.');
        }
      }, 20000);

      if (role === 'host') {
        const peer = await occupyHost(roomName);
        if (!aliveRef.current || !inCallRef.current) {
          peer.destroy();
          stopStream(stream);
          return;
        }
        peerRef.current = peer;
        bindPeer(peer);
        if (!connectedRef.current) setStatus('Ждём собеседника');
        startingRef.current = false;
        return;
      }

      const peer = await createPeer();
      peerRef.current = peer;
      bindPeer(peer);
      await waitForPeer(peer);
      if (!aliveRef.current || !inCallRef.current) {
        peer.destroy();
        stopStream(stream);
        return;
      }
      startingRef.current = false;
      setStatus('Ждём хозяина звонка');
      connectData(roomName);
      dialHost(roomName);
    } catch (error) {
      startingRef.current = false;
      inCallRef.current = false;
      window.clearTimeout(retryRef.current);
      window.clearTimeout(watchTimerRef.current);
      for (const call of callsRef.current.values()) call.close();
      callsRef.current.clear();
      for (const conn of connsRef.current.values()) conn.close();
      connsRef.current.clear();
      const peer = peerRef.current;
      peerRef.current = null;
      peer?.destroy();
      stopStream(localRef.current);
      localRef.current = null;
      setLocalStream(null);
      remotesRef.current = [];
      setRemotes([]);
      messagesRef.current = [];
      pendingChatRef.current = [];
      setMessages([]);
      setChatDraft('');
      setChatOpen(false);
      setInCall(false);
      setJoining(false);
      if (isCameraError(error)) {
        setStatus(peerErrorText(error, 'Не получилось включить камеру и микрофон.'));
        return;
      }
      if (isUnavailableId(error)) {
        setStatus('Не получилось занять комнату за 20 секунд. Закройте старую вкладку с этой комнатой и войдите снова.');
        return;
      }
      setStatus(peerErrorText(error, 'Не получилось начать звонок. Разрешите камеру и микрофон.'));
    }
  };

  const createRoom = () => {
    const displayName = name.trim();
    if (!displayName) {
      setStatus('Напишите, как вас показать на звонке.');
      return;
    }
    const next = makeRoomCode();
    setRoom(next);
    roomRef.current = next;
    setRole('host');
    writeSession('calls-role', 'host');
    writeSession('calls-room', next);
    const url = new URL(window.location.href);
    url.searchParams.set('room', next);
    window.history.replaceState(window.history.state, '', url);
    void startCall(next);
  };

  const copyInvite = async () => {
    if (!room.trim()) {
      setStatus('Сначала создайте звонок или вставьте код.');
      return;
    }
    const link = inviteLink(room.trim());
    setStatus((await copyText(link)) ? 'Ссылка скопирована.' : link);
  };

  const toggleTrack = (kind: 'audio' | 'video', enabled: boolean) => {
    const stream = localRef.current;
    if (!stream) return;
    const tracks = kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks();
    tracks.forEach((mediaTrack) => {
      mediaTrack.enabled = enabled;
    });
  };

  const toggleMic = () => {
    const next = !micOn;
    toggleTrack('audio', next);
    setMicOn(next);
  };

  const toggleCam = () => {
    const next = !camOn;
    toggleTrack('video', next);
    setCamOn(next);
  };

  const sendChat = (event: FormEvent) => {
    event.preventDefault();
    const text = chatDraft.trim();
    if (!text || !inCallRef.current) return;
    const message = makeOutgoingMessage(nameRef.current, text);
    rememberChat([message]);
    setChatDraft('');
    const packet = { kind: 'msg' as const, message: publicMessage(message) };
    if (hasOpenData()) sendPacket(packet);
    else pendingChatRef.current.push(packet.message);
  };

  return (
    <div className={`call-panel${inCall ? ' is-live' : ''}`}>
      {!inCall && joining && <CallJoining status={status} />}
      {!inCall && !joining && (
        <CallLobby
          invite={invite}
          preview={preview}
          role={role}
          name={name}
          room={room}
          status={status}
          micOn={micOn}
          camOn={camOn}
          localVideo={localVideo}
          onRole={setRole}
          onName={setName}
          onRoom={setRoom}
          onCreateRoom={createRoom}
          onPreview={() => void preparePreview()}
          onToggleMic={toggleMic}
          onToggleCam={toggleCam}
          onFlipCamera={() => void flipCamera()}
          onStart={() => void startCall()}
          onLeave={leaveCall}
          showHome={!embedded && !compact}
        />
      )}
      {inCall && (
        <CallStage
          name={name}
          remotes={remotes}
          status={status}
          messages={messages}
          draft={chatDraft}
          chatOpen={chatOpen}
          micOn={micOn}
          camOn={camOn}
          localVideo={localVideo}
          logRef={logRef}
          onDraft={setChatDraft}
          onSend={sendChat}
          onToggleChat={() => setChatOpen((open) => !open)}
          onToggleMic={toggleMic}
          onToggleCam={toggleCam}
          onFlipCamera={() => void flipCamera()}
          onCopyInvite={() => void copyInvite()}
          onHangUp={leaveCall}
        />
      )}
    </div>
  );
}

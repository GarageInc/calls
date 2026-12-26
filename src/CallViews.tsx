import { useEffect, useRef, type FormEvent, type RefObject } from 'react';
import { formatTime, isFiniteTime, type CallChatMessage } from './callChat';
import { useCameraFlip, useCompact } from './compact';
import { attachStream } from './p2p';

export type CallRole = 'guest' | 'host';

export type RemoteTile = {
  id: string;
  name: string;
  stream: MediaStream | null;
};

function RemoteVideo({ stream }: { stream: MediaStream | null }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    attachStream(video.current, stream);
  }, [stream]);
  return <video ref={video} autoPlay playsInline />;
}

export function CallLobby({
  invite,
  preview,
  role,
  name,
  room,
  status,
  micOn,
  camOn,
  localVideo,
  onRole,
  onName,
  onRoom,
  onCreateRoom,
  onPreview,
  onToggleMic,
  onToggleCam,
  onFlipCamera,
  onStart,
  onLeave,
  showHome = true,
}: {
  invite: boolean;
  preview: boolean;
  role: CallRole;
  name: string;
  room: string;
  status: string;
  micOn: boolean;
  camOn: boolean;
  localVideo: RefObject<HTMLVideoElement | null>;
  onRole: (role: CallRole) => void;
  onName: (value: string) => void;
  onRoom: (value: string) => void;
  onCreateRoom: () => void;
  onPreview: () => void;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onFlipCamera: () => void;
  onStart: () => void;
  onLeave: () => void;
  showHome?: boolean;
}) {
  const canFlip = useCameraFlip();
  const joiningByLink = invite || role === 'guest';

  return (
    <div className="lesson-join">
      <div className="lesson-join-card">
        <p className="launch-kicker">{invite ? 'Приглашение на звонок' : 'Звонки'}</p>
        <h1>{invite ? 'Вас ждут на звонке' : joiningByLink ? 'Войти по ссылке' : 'Создать звонок'}</h1>
        <p className="panel-lead">
          {invite
            ? 'Напишите, как вас зовут, проверьте камеру и войдите.'
            : joiningByLink
              ? 'Вставьте ссылку или код, напишите имя, проверьте камеру и войдите.'
              : 'Напишите имя. После создания сразу откроется звонок.'}
        </p>
        <label className="field">
          Как вас зовут
          <input value={name} onChange={(event) => onName(event.target.value)} autoComplete="name" maxLength={40} />
        </label>
        {!invite && joiningByLink && (
          <label className="field">
            Ссылка или код
            <input
              value={room}
              onChange={(event) => onRoom(event.target.value)}
              placeholder="Вставьте ссылку"
              maxLength={180}
            />
          </label>
        )}
        {preview && (
          <div className="lesson-preview">
            <video ref={localVideo} autoPlay muted playsInline />
            <p>{camOn ? 'Вас видно. Можно войти.' : 'Камера выключена. Вас не видно.'}</p>
          </div>
        )}
        <div className="dialog-actions lesson-join-actions">
          {!joiningByLink && (
            <button type="button" className="xp-btn is-primary" onClick={onCreateRoom}>
              Создать звонок
            </button>
          )}
          {joiningByLink && !preview && (
            <button type="button" className="xp-btn is-primary" onClick={onPreview}>
              Проверить камеру
            </button>
          )}
          {preview && (
            <>
              <button type="button" className={`xp-btn${micOn ? '' : ' is-off'}`} onClick={onToggleMic}>
                {micOn ? 'Микрофон включён' : 'Микрофон выключен'}
              </button>
              <button type="button" className={`xp-btn${camOn ? '' : ' is-off'}`} onClick={onToggleCam}>
                {camOn ? 'Камера включена' : 'Камера выключена'}
              </button>
              {canFlip && (
                <button type="button" className="xp-btn" onClick={onFlipCamera}>
                  Сменить камеру
                </button>
              )}
              <button type="button" className="xp-btn is-primary" onClick={onStart}>
                Войти
              </button>
            </>
          )}
          {!invite && joiningByLink && (
            <button type="button" className="xp-btn" onClick={() => onRole('host')}>
              Создать новый звонок
            </button>
          )}
          {!invite && !joiningByLink && (
            <button type="button" className="xp-btn" onClick={() => onRole('guest')}>
              У меня есть ссылка
            </button>
          )}
          {showHome && (
            <button type="button" className="xp-btn" onClick={onLeave}>
              На главную
            </button>
          )}
        </div>
        {status && <p className="status-line">{status}</p>}
      </div>
    </div>
  );
}

export function CallJoining({ status }: { status: string }) {
  return (
    <div className="lesson-join">
      <div className="lesson-join-card">
        <p className="launch-kicker">Звонки</p>
        <h1>Входим на звонок</h1>
        <p className="panel-lead">{status || 'Входим на звонок...'}</p>
      </div>
    </div>
  );
}

export function CallStage({
  name,
  remotes,
  status,
  messages,
  draft,
  chatOpen,
  micOn,
  camOn,
  localVideo,
  logRef,
  onDraft,
  onSend,
  onToggleChat,
  onToggleMic,
  onToggleCam,
  onFlipCamera,
  onCopyInvite,
  onHangUp,
}: {
  name: string;
  remotes: RemoteTile[];
  status: string;
  messages: CallChatMessage[];
  draft: string;
  chatOpen: boolean;
  micOn: boolean;
  camOn: boolean;
  localVideo: RefObject<HTMLVideoElement | null>;
  logRef: RefObject<HTMLDivElement | null>;
  onDraft: (value: string) => void;
  onSend: (event: FormEvent) => void;
  onToggleChat: () => void;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onFlipCamera: () => void;
  onCopyInvite: () => void;
  onHangUp: () => void;
}) {
  const compact = useCompact();
  const canFlip = useCameraFlip();
  const sideChat = !compact && chatOpen;
  const waiting = remotes.length === 0;

  return (
    <div className={`lesson-live${sideChat ? ' has-chat' : ''}`}>
      <div className="lesson-main">
        <div className={`video-grid${remotes.length > 1 ? ' is-many' : ''}`}>
          {remotes.map((remote) => (
            <figure key={remote.id}>
              <RemoteVideo stream={remote.stream} />
              <figcaption>{remote.name}</figcaption>
            </figure>
          ))}
          <figure className="is-local">
            <video ref={localVideo} autoPlay muted playsInline />
            <figcaption>{name.trim() || 'Вы'}</figcaption>
          </figure>
          <p className="lesson-status">{status}</p>
        </div>
        {chatOpen && (compact || sideChat) && (
          <aside className={`lesson-panel call-chat${compact ? ' is-sheet' : ''}`} aria-label="Чат звонка">
            <p className="call-chat-note">После звонка сообщения пропадут.</p>
            <div className="chat-log" ref={logRef} aria-live="polite">
              {messages.length === 0 && <p className="chat-empty">Пока нет сообщений. Напишите первое.</p>}
              {messages.map((item) => (
                <article key={item.id} className={item.mine ? 'is-mine' : ''}>
                  <header>
                    <strong>{item.name}</strong>
                    <time dateTime={isFiniteTime(item.at) ? new Date(item.at).toISOString() : undefined}>
                      {formatTime(item.at)}
                    </time>
                  </header>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
            <form className="chat-compose" onSubmit={onSend}>
              <label className="field">
                Сообщение
                <input value={draft} onChange={(event) => onDraft(event.target.value)} maxLength={2000} />
              </label>
              <button type="submit" className="xp-btn is-primary">
                Отправить
              </button>
            </form>
            {compact && (
              <button type="button" className="xp-btn" onClick={onToggleChat}>
                Закрыть чат
              </button>
            )}
          </aside>
        )}
      </div>
      <div className="lesson-bar">
        <button type="button" className={`xp-btn${micOn ? '' : ' is-off'}`} onClick={onToggleMic}>
          {micOn ? 'Микрофон' : 'Микрофон выкл'}
        </button>
        <button type="button" className={`xp-btn${camOn ? '' : ' is-off'}`} onClick={onToggleCam}>
          {camOn ? 'Камера' : 'Камера выкл'}
        </button>
        {canFlip && (
          <button type="button" className="xp-btn" onClick={onFlipCamera}>
            Сменить камеру
          </button>
        )}
        <button type="button" className={`xp-btn${chatOpen ? ' is-primary' : ''}`} onClick={onToggleChat}>
          Чат
        </button>
        <button type="button" className={`xp-btn${waiting && !chatOpen ? ' is-primary' : ''}`} onClick={onCopyInvite}>
          Скопировать ссылку
        </button>
        <button type="button" className="xp-btn lesson-hangup" onClick={onHangUp}>
          Завершить
        </button>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { COMPACT_QUERY } from './compact';
import { desk } from './config';
import {
  DESKTOP_ORDER,
  WINDOW_META,
  clampIcon,
  clampWindow,
  defaultIconPositions,
  initialWindows,
  raiseWindow,
  type DeskWindow,
  type IconPoint,
} from './deskLayout';
import { DesktopIcon, type WindowId } from './icons';
import { WindowChrome } from './WindowChrome';
import { CallPanel } from './Call';
import { HelpPanel } from './Help';
import { roomFromLocation } from './invite';
import { isCallRoom } from './rooms';
import { readSession } from './storage';

function readCallHost(room: string) {
  return Boolean(room) && readSession('calls-role') === 'host' && readSession('calls-room') === room;
}

export default function App() {
  const invitedRoom = roomFromLocation();
  const invite = isCallRoom(invitedRoom);
  const openedWithInvite = useRef(invite);
  const [callOpen, setCallOpen] = useState(() => invite || window.matchMedia(COMPACT_QUERY).matches);
  const [live, setLive] = useState(false);
  const [windows, setWindows] = useState<DeskWindow[]>(() => initialWindows());
  const [startOpen, setStartOpen] = useState(false);
  const [selectedIcon, setSelectedIcon] = useState<WindowId | null>(null);
  const [clock, setClock] = useState(() => new Date());
  const [iconPos, setIconPos] = useState<Record<WindowId, IconPoint>>(defaultIconPositions);
  const [poweredOff, setPoweredOff] = useState(false);
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
  const drag = useRef<{ id: WindowId; dx: number; dy: number } | null>(null);
  const iconDrag = useRef<{ id: WindowId; dx: number; dy: number; moved: boolean } | null>(null);
  const skipIconClick = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const media = window.matchMedia(COMPACT_QUERY);
    const onResize = () => {
      const nextCompact = media.matches;
      setCompact(nextCompact);
      setIconPos((current) => {
        const next = { ...current };
        for (const id of DESKTOP_ORDER) next[id] = clampIcon(current[id], window.innerWidth, window.innerHeight);
        return next;
      });
      setWindows((list) =>
        list.map((item) =>
          clampWindow(nextCompact ? item : { ...item, w: WINDOW_META[item.id].w, h: WINDOW_META[item.id].h }, window.innerWidth, window.innerHeight),
        ),
      );
    };
    window.addEventListener('resize', onResize);
    media.addEventListener('change', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      media.removeEventListener('change', onResize);
    };
  }, []);

  useEffect(() => {
    if (!startOpen) return;
    const close = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.start-menu, .start-btn')) return;
      setStartOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [startOpen]);

  const openCall = useCallback(() => {
    setCallOpen(true);
    setStartOpen(false);
    setSelectedIcon('call');
  }, []);

  const openWindow = useCallback(
    (id: WindowId) => {
      if (id === 'call') {
        openCall();
        return;
      }
      setWindows((list) => raiseWindow(list, id).map((item) => (item.id === 'call' ? { ...item, open: false } : item)));
      setStartOpen(false);
      setSelectedIcon(id);
    },
    [openCall],
  );

  const closeWindow = (id: WindowId) => {
    setWindows((list) => list.map((item) => (item.id === id ? { ...item, open: false, maximized: false } : item)));
  };

  const minimizeWindow = (id: WindowId) => {
    setWindows((list) => list.map((item) => (item.id === id ? { ...item, minimized: true } : item)));
  };

  const toggleMaximize = (id: WindowId) => {
    setWindows((list) =>
      raiseWindow(list, id).map((item) => (item.id === id ? { ...item, maximized: !item.maximized } : item)),
    );
  };

  const onTitlePointerDown = (id: WindowId, event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    const current = windows.find((item) => item.id === id);
    if (!current) return;
    openWindow(id);
    if (current.maximized) return;
    const stage = stageRef.current?.getBoundingClientRect();
    drag.current = {
      id,
      dx: event.clientX - (stage?.left ?? 0) - current.x,
      dy: event.clientY - (stage?.top ?? 0) - current.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onTitlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const { id, dx, dy } = drag.current;
    const stage = stageRef.current?.getBoundingClientRect();
    const maxX = Math.max(0, (stage?.width ?? window.innerWidth) - 96);
    const maxY = Math.max(0, (stage?.height ?? window.innerHeight) - 36);
    const x = Math.min(maxX, Math.max(0, event.clientX - (stage?.left ?? 0) - dx));
    const y = Math.min(maxY, Math.max(0, event.clientY - (stage?.top ?? 0) - dy));
    setWindows((list) => list.map((item) => (item.id === id ? { ...item, x, y } : item)));
  };

  const onIconPointerDown = (id: WindowId, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    setSelectedIcon(id);
    const point = iconPos[id];
    iconDrag.current = { id, dx: event.clientX - point.x, dy: event.clientY - point.y, moved: false };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* some environments reject capture for this pointer */
    }
  };

  const onIconPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = iconDrag.current;
    if (!current) return;
    const next = clampIcon(
      { x: event.clientX - current.dx, y: event.clientY - current.dy },
      window.innerWidth,
      window.innerHeight,
    );
    if (!current.moved && Math.hypot(next.x - iconPos[current.id].x, next.y - iconPos[current.id].y) < 4) return;
    current.moved = true;
    setIconPos((positions) => ({ ...positions, [current.id]: next }));
  };

  const onIconPointerUp = () => {
    const current = iconDrag.current;
    iconDrag.current = null;
    if (current?.moved) skipIconClick.current = true;
  };

  const openShortcut = (id: WindowId) => {
    if (skipIconClick.current) {
      skipIconClick.current = false;
      return;
    }
    openWindow(id);
  };

  const leaveCall = () => {
    setCallOpen(compact ? true : false);
    setLive(false);
    const url = new URL(window.location.href);
    url.search = '';
    window.history.replaceState({}, '', url);
    openedWithInvite.current = false;
  };

  const openWindows = windows.filter((item) => item.open);
  const visibleWindows = openWindows.filter((item) => !item.minimized);
  const activeId = visibleWindows.reduce<WindowId | null>((best, item) => {
    if (!best) return item.id;
    const current = visibleWindows.find((entry) => entry.id === best);
    return !current || item.z >= current.z ? item.id : best;
  }, null);
  const timeLabel = clock.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const helpOpen = Boolean(windows.find((item) => item.id === 'help')?.open);

  if (callOpen) {
    return (
      <div className="lesson-shell">
        <CallPanel
          invite={openedWithInvite.current && !readCallHost(invitedRoom || roomFromLocation())}
          onCallState={setLive}
          onLeave={leaveCall}
        />
      </div>
    );
  }

  return (
    <div className={`desk${live ? ' is-call' : ''}${compact ? ' is-compact' : ''}`}>
      <div className="wallpaper" aria-hidden="true" />

      {!compact && (
        <div className="desk-icons">
          {DESKTOP_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className={`desk-icon${selectedIcon === id ? ' is-selected' : ''}`}
              style={{ left: iconPos[id].x, top: iconPos[id].y }}
              onClick={() => openShortcut(id)}
              onPointerDown={(event) => onIconPointerDown(id, event)}
              onPointerMove={onIconPointerMove}
              onPointerUp={onIconPointerUp}
            >
              <span className="desk-icon-glyph">
                <DesktopIcon id={id} />
              </span>
              <span>{WINDOW_META[id].label}</span>
            </button>
          ))}
        </div>
      )}

      <div className={`windows-layer${compact ? ' is-compact' : ''}`}>
        {!compact && (
          <div className="desk-stage" ref={stageRef}>
            {windows
              .filter((item) => item.id !== 'call')
              .map((item) => (
                <WindowChrome
                  key={item.id}
                  item={item}
                  active={item.id === activeId}
                  onOpen={() => openWindow(item.id)}
                  onMinimize={() => minimizeWindow(item.id)}
                  onToggleMaximize={() => toggleMaximize(item.id)}
                  onClose={() => closeWindow(item.id)}
                  onTitlePointerDown={(event) => onTitlePointerDown(item.id, event)}
                  onTitlePointerMove={onTitlePointerMove}
                  onTitlePointerUp={() => {
                    drag.current = null;
                  }}
                >
                  {item.open ? <HelpPanel /> : null}
                </WindowChrome>
              ))}
          </div>
        )}

        {compact && (
          <div className="mobile-stack">
            {helpOpen ? (
              <section>
                <h2>Справка</h2>
                <HelpPanel />
              </section>
            ) : (
              <section>
                <h2>Звонки</h2>
                <p className="panel-lead">Напишите имя и создайте звонок. Вы сразу окажетесь на звонке. Ссылку можно скопировать уже внутри.</p>
                <button type="button" className="xp-btn is-primary" onClick={openCall}>
                  Открыть звонок
                </button>
              </section>
            )}
          </div>
        )}
      </div>

      {compact ? (
        <nav className="mobile-tabbar" aria-label="Главные программы">
          <button type="button" className="is-active" onClick={openCall}>
            <DesktopIcon id="call" />
            <span>Звонок</span>
          </button>
          <button type="button" onClick={() => openWindow('help')}>
            <DesktopIcon id="help" />
            <span>Справка</span>
          </button>
        </nav>
      ) : (
        <footer className="taskbar">
          <button type="button" className="start-btn" aria-label="Пуск" onClick={() => setStartOpen((value) => !value)}>
            <span className="start-flag" aria-hidden="true" />
            пуск
          </button>
          {startOpen && (
            <div className="start-menu" role="menu">
              <div className="start-user">
                <span className="start-avatar" aria-hidden="true">
                  З
                </span>
                <strong>{desk.name}</strong>
              </div>
              <div className="start-body">
                <div className="start-apps">
                  {DESKTOP_ORDER.map((id) => (
                    <button key={id} type="button" onClick={() => openWindow(id)}>
                      <DesktopIcon id={id} />
                      {WINDOW_META[id].label}
                    </button>
                  ))}
                </div>
                <div className="start-places">
                  <button type="button" onClick={openCall}>
                    Звонок
                  </button>
                  <button type="button" onClick={() => openWindow('help')}>
                    Справка
                  </button>
                  <button type="button" className="start-power" onClick={() => setPoweredOff(true)}>
                    Выключить
                  </button>
                </div>
              </div>
            </div>
          )}
          <div className="task-buttons">
            {openWindows
              .filter((item) => item.id !== 'call')
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`${item.minimized ? 'is-min' : ''}${item.id === activeId ? ' is-active' : ''}`}
                  onClick={() => {
                    if (item.minimized || item.id !== activeId) openWindow(item.id);
                    else minimizeWindow(item.id);
                  }}
                >
                  {item.title}
                </button>
              ))}
          </div>
          <time className="task-clock">{timeLabel}</time>
        </footer>
      )}

      {poweredOff && (
        <div className="power-off">
          <p>Сервис выключен. Можно закрыть вкладку.</p>
          <button type="button" onClick={() => setPoweredOff(false)}>
            Вернуться на рабочий стол
          </button>
        </div>
      )}
    </div>
  );
}

import type { WindowId } from './icons';

export interface DeskWindow {
  id: WindowId;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
  maximized: boolean;
  open: boolean;
}

export const WINDOW_META: Record<WindowId, { title: string; label: string; w: number; h: number }> = {
  call: { title: 'Звонок', label: 'Звонок', w: 560, h: 520 },
  help: { title: 'Справка', label: 'Справка', w: 460, h: 420 },
};

export const DESKTOP_ORDER: WindowId[] = ['call', 'help'];
export const ICON_W = 76;
export const ICON_H = 76;
export const ICON_ORIGIN = { x: 10, y: 12 };

export type IconPoint = { x: number; y: number };

export function defaultIconPositions(): Record<WindowId, IconPoint> {
  return {
    call: { x: ICON_ORIGIN.x, y: ICON_ORIGIN.y },
    help: { x: ICON_ORIGIN.x, y: ICON_ORIGIN.y + ICON_H },
  };
}

export function clampIcon(point: IconPoint, width: number, height: number): IconPoint {
  return {
    x: Math.min(Math.max(0, point.x), Math.max(0, width - ICON_W)),
    y: Math.min(Math.max(0, point.y), Math.max(0, height - 30 - ICON_H)),
  };
}

export function clampWindow(item: DeskWindow, width: number, height: number): DeskWindow {
  const maxW = Math.max(280, width - 16);
  const maxH = Math.max(180, height - 46);
  return {
    ...item,
    w: Math.min(item.w, maxW),
    h: Math.min(item.h, maxH),
    x: Math.min(Math.max(0, item.x), Math.max(0, width - 96)),
    y: Math.min(Math.max(0, item.y), Math.max(0, height - 58)),
  };
}

export function initialWindows(): DeskWindow[] {
  const width = typeof window === 'undefined' ? 1440 : window.innerWidth;
  const height = typeof window === 'undefined' ? 900 : window.innerHeight;
  return DESKTOP_ORDER.map((id, index) =>
    clampWindow(
      {
        id,
        title: WINDOW_META[id].title,
        x: 120 + index * 24,
        y: 36 + index * 18,
        w: WINDOW_META[id].w,
        h: WINDOW_META[id].h,
        z: index + 1,
        minimized: false,
        maximized: false,
        open: false,
      },
      width,
      height,
    ),
  );
}

export function raiseWindow(list: DeskWindow[], id: WindowId) {
  const top = Math.max(0, ...list.map((item) => item.z)) + 1;
  return list.map((item) => (item.id === id ? { ...item, z: top, minimized: false, open: true } : item));
}

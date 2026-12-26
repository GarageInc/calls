import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDataConnection, FakeMediaConnection, FakePeer } from './test/fakePeer';
import { mockCamera, mockCameraDenied } from './test/media';

vi.mock('peerjs', () => ({ default: FakePeer }));

const { CallPanel } = await import('./Call');

beforeEach(() => {
  mockCamera();
  FakePeer.instances = [];
  window.history.replaceState({}, '', '/');
  sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
  sessionStorage.clear();
});

async function fillName(user: ReturnType<typeof userEvent.setup>, name = 'Анна') {
  await user.type(screen.getByLabelText('Как вас зовут'), name);
}

async function previewCamera(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Проверить камеру' }));
  expect(await screen.findByRole('button', { name: 'Войти' })).toBeInTheDocument();
}

describe('звонок', () => {
  it('камера не включается до создания звонка', () => {
    const { getUserMedia } = mockCamera();
    render(<CallPanel />);
    expect(screen.getByRole('heading', { name: 'Создать звонок' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Создать звонок' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'У меня есть ссылка' })).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Проверить камеру' })).not.toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('без имени не создаёт звонок', async () => {
    const user = userEvent.setup();
    const { getUserMedia } = mockCamera();
    render(<CallPanel />);
    await user.click(screen.getByRole('button', { name: 'Создать звонок' }));
    expect(screen.getByText('Напишите, как вас показать на звонке.')).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('после создания сразу входит на звонок', async () => {
    const user = userEvent.setup();
    render(<CallPanel />);
    await fillName(user, 'Хозяин');
    await user.click(screen.getByRole('button', { name: 'Создать звонок' }));
    expect(await screen.findByText('Ждём собеседника')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Создать звонок' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Создать звонок' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Скопировать ссылку' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Сменить камеру' })).not.toBeInTheDocument();
    expect(screen.queryByText('Собеседник')).not.toBeInTheDocument();
  });

  it('повторно открытый звонок показывает уже введённое имя', async () => {
    const user = userEvent.setup();
    const first = render(<CallPanel />);
    await fillName(user);
    first.unmount();
    render(<CallPanel />);
    expect(screen.getByLabelText('Как вас зовут')).toHaveValue('Анна');
  });

  it('ссылка звонка не спрашивает код комнаты', () => {
    window.history.replaceState({}, '', '/?room=CallDesk-abc12xyz');
    render(<CallPanel invite />);
    expect(screen.getByRole('heading', { name: 'Вас ждут на звонке' })).toBeInTheDocument();
    expect(screen.getByLabelText('Как вас зовут')).toBeInTheDocument();
    expect(screen.queryByLabelText('Ссылка или код')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Создать звонок' })).not.toBeInTheDocument();
  });

  it('если камера не открылась, пишет об этом', async () => {
    mockCameraDenied();
    window.history.replaceState({}, '', '/?room=CallDesk-abc12xyz');
    const user = userEvent.setup();
    render(<CallPanel invite />);
    await fillName(user);
    await user.click(screen.getByRole('button', { name: 'Проверить камеру' }));
    expect(await screen.findByText(/Разрешите камеру и микрофон/)).toBeInTheDocument();
  });

  it('хозяин создаёт комнату и останавливает камеру после завершения', async () => {
    const { stream } = mockCamera();
    const user = userEvent.setup();
    render(<CallPanel />);
    await fillName(user, 'Хозяин');
    await user.click(screen.getByRole('button', { name: 'Создать звонок' }));
    expect(await screen.findByText('Ждём собеседника')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Завершить' }));
    expect(stream.audio.stop).toHaveBeenCalled();
    expect(stream.video.stop).toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Создать звонок' })).toBeInTheDocument();
  });

  it('хозяин держит двух гостей на одном звонке', async () => {
    const user = userEvent.setup();
    render(<CallPanel />);
    await fillName(user, 'Хозяин');
    await user.click(screen.getByRole('button', { name: 'Создать звонок' }));
    expect(await screen.findByText('Ждём собеседника')).toBeInTheDocument();
    const host = FakePeer.instances.find((peer) => peer.id.startsWith('CallDesk-'));
    expect(host).toBeTruthy();
    const first = new FakeMediaConnection('guest-one');
    const second = new FakeMediaConnection('guest-two');
    host?.emit('call', first);
    first.emit('stream', { id: 'stream-one' });
    expect(await screen.findByText('Собеседник на связи.')).toBeInTheDocument();
    host?.emit('call', second);
    second.emit('stream', { id: 'stream-two' });
    expect(await screen.findByText('На звонке 3 человека.')).toBeInTheDocument();
    expect(document.querySelectorAll('.video-grid figure')).toHaveLength(3);
  });

  it('гость с меньшим id звонит второму гостю', async () => {
    window.history.replaceState({}, '', '/?room=CallDesk-abc12xyz');
    const user = userEvent.setup();
    render(<CallPanel invite />);
    await fillName(user);
    await previewCamera(user);
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText(/Звоним|Ждём хозяина звонка/)).toBeInTheDocument();
    const guest = FakePeer.instances.find((peer) => peer.id.startsWith('guest-'));
    expect(guest).toBeTruthy();
    const hostConn = guest?.connections['CallDesk-abc12xyz']?.[0];
    hostConn?.emit('open');
    hostConn?.emit('data', {
      kind: 'roster',
      peers: [
        { id: guest!.id, name: 'Анна' },
        { id: 'CallDesk-abc12xyz', name: 'Хозяин' },
        { id: 'zzz-guest', name: 'Борис' },
      ],
    });
    expect(guest?.calls).toContain('zzz-guest');
  });

  it('чат звонка идёт по связи и нигде не сохраняется', async () => {
    const user = userEvent.setup();
    render(<CallPanel />);
    await fillName(user, 'Хозяин');
    await user.click(screen.getByRole('button', { name: 'Создать звонок' }));
    expect(await screen.findByText('Ждём собеседника')).toBeInTheDocument();
    const host = FakePeer.instances.find((peer) => peer.id.startsWith('CallDesk-'));
    expect(host).toBeTruthy();
    const first = new FakeDataConnection('guest-one');
    const second = new FakeDataConnection('guest-two');
    host?.emit('connection', first);
    first.emit('open');
    host?.emit('connection', second);
    second.emit('open');

    await user.click(screen.getByRole('button', { name: 'Чат' }));
    expect(screen.getByText('После звонка сообщения пропадут.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Сообщение'), 'Секрет чата');
    await user.click(screen.getByRole('button', { name: 'Отправить' }));
    expect(await screen.findByText('Секрет чата')).toBeInTheDocument();
    expect(first.sent.some((item) => item && typeof item === 'object' && (item as { kind?: string }).kind === 'msg')).toBe(
      true,
    );
    expect(second.sent.some((item) => item && typeof item === 'object' && (item as { kind?: string }).kind === 'msg')).toBe(
      true,
    );

    first.emit('data', {
      kind: 'msg',
      message: { id: 'guest-msg-1', name: 'Анна', text: 'Привет с той стороны', at: Date.now() },
    });
    expect(await screen.findByText('Привет с той стороны')).toBeInTheDocument();
    expect(
      second.sent.some(
        (item) =>
          item &&
          typeof item === 'object' &&
          (item as { kind?: string; message?: { id?: string } }).kind === 'msg' &&
          (item as { message?: { id?: string } }).message?.id === 'guest-msg-1',
      ),
    ).toBe(true);
    expect(
      first.sent.some(
        (item) =>
          item &&
          typeof item === 'object' &&
          (item as { kind?: string; message?: { id?: string } }).message?.id === 'guest-msg-1',
      ),
    ).toBe(false);

    const stored = [
      ...Array.from({ length: localStorage.length }, (_, index) => localStorage.getItem(localStorage.key(index) ?? '')),
      ...Array.from({ length: sessionStorage.length }, (_, index) => sessionStorage.getItem(sessionStorage.key(index) ?? '')),
    ].join('\n');
    expect(stored).not.toContain('Секрет чата');
    expect(stored).not.toContain('Привет с той стороны');

    await user.click(screen.getByRole('button', { name: 'Завершить' }));
    expect(await screen.findByRole('heading', { name: 'Создать звонок' })).toBeInTheDocument();
    expect(screen.getByLabelText('Как вас зовут')).toHaveValue('Хозяин');
    await user.click(screen.getByRole('button', { name: 'Создать звонок' }));
    expect(await screen.findByText('Ждём собеседника')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Чат' }));
    expect(screen.queryByText('Секрет чата')).not.toBeInTheDocument();
    expect(screen.queryByText('Привет с той стороны')).not.toBeInTheDocument();
  });

  it('гость пишет в чат хозяину', async () => {
    window.history.replaceState({}, '', '/?room=CallDesk-abc12xyz');
    const user = userEvent.setup();
    render(<CallPanel invite />);
    await fillName(user);
    await previewCamera(user);
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText(/Звоним|Ждём хозяина звонка/)).toBeInTheDocument();
    const guest = FakePeer.instances.find((peer) => peer.id.startsWith('guest-'));
    const hostConn = guest?.connections['CallDesk-abc12xyz']?.[0];
    hostConn?.emit('open');
    await user.click(screen.getByRole('button', { name: 'Чат' }));
    await user.type(screen.getByLabelText('Сообщение'), 'Я на связи');
    await user.click(screen.getByRole('button', { name: 'Отправить' }));
    expect(await screen.findByText('Я на связи')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Сменить камеру' })).not.toBeInTheDocument();
    expect(
      hostConn?.sent.some(
        (item) =>
          item &&
          typeof item === 'object' &&
          (item as { kind?: string; message?: { text?: string } }).kind === 'msg' &&
          (item as { message?: { text?: string } }).message?.text === 'Я на связи',
      ),
    ).toBe(true);
    const stored = Array.from({ length: localStorage.length }, (_, index) =>
      localStorage.getItem(localStorage.key(index) ?? ''),
    ).join('\n');
    expect(stored).not.toContain('Я на связи');
  });

  it('на телефоне после создания есть Сменить камеру', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes('max-width') || query.includes('pointer: coarse'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as typeof window.matchMedia;
    try {
      const user = userEvent.setup();
      render(<CallPanel />);
      expect(screen.queryByRole('button', { name: 'На главную' })).not.toBeInTheDocument();
      await fillName(user, 'Хозяин');
      await user.click(screen.getByRole('button', { name: 'Создать звонок' }));
      expect(await screen.findByText('Ждём собеседника')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Сменить камеру' })).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });

  it('гость может вставить целую ссылку звонка', async () => {
    const user = userEvent.setup();
    render(<CallPanel />);
    await user.click(screen.getByRole('button', { name: 'У меня есть ссылка' }));
    expect(screen.getByRole('heading', { name: 'Войти по ссылке' })).toBeInTheDocument();
    await fillName(user);
    await user.type(screen.getByLabelText('Ссылка или код'), 'https://zvonki.pages.dev/?room=CallDesk-abc12xyz');
    expect(screen.getByLabelText('Ссылка или код')).toHaveValue('CallDesk-abc12xyz');
    await previewCamera(user);
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText(/Звоним|Ждём хозяина звонка/)).toBeInTheDocument();
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('рабочий стол звонков', () => {
  it('сразу открывает рабочий стол без кнопки запуска', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Пуск' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Звонок' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Запустить' })).not.toBeInTheDocument();
  });

  it('открывает создание звонка с рабочего стола', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Звонок' }));
    expect(screen.getByRole('heading', { name: 'Создать звонок' })).toBeInTheDocument();
    expect(screen.getByLabelText('Как вас зовут')).toBeInTheDocument();
  });

  it('ссылка комнаты сразу открывает вход на звонок', () => {
    window.history.replaceState({}, '', '/?room=CallDesk-abc12xyz');
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Вас ждут на звонке' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Ссылка или код')).not.toBeInTheDocument();
  });
});

'use client';

import { FormEvent, useEffect, useState } from 'react';

interface WorkLogRow {
  id: string;
  workDate: string;
  plannedStartTime: string;
  plannedEndTime: string;
  actualStartTime: string | null;
  actualEndTime: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
  workedMinutes: number | null;
}

type ScreenState = 'checking' | 'anonymous' | 'authenticated';

function localDateValue() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toUtcIso(date: string, time: string) {
  return new Date(`${date}T${time}`).toISOString();
}

function formatShiftDate(value: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatDuration(minutes: number | null) {
  if (minutes === null) return 'Расчёт недоступен';
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours} ч ${remainder} мин` : `${hours} ч`;
}

const statusLabels: Record<WorkLogRow['status'], string> = {
  DRAFT: 'Черновик',
  SUBMITTED: 'Отправлена',
  APPROVED: 'Подтверждена',
  REJECTED: 'Отклонена',
};

export default function Home() {
  const [screen, setScreen] = useState<ScreenState>('checking');
  const [workLogs, setWorkLogs] = useState<WorkLogRow[]>([]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shiftDate, setShiftDate] = useState(localDateValue);
  const [plannedStart, setPlannedStart] = useState('07:00');
  const [plannedEnd, setPlannedEnd] = useState('15:30');
  const [actualStart, setActualStart] = useState('');
  const [actualEnd, setActualEnd] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function loadWorkLogs() {
    const response = await fetch('/api/work-logs', { cache: 'no-store' });
    if (response.status === 401) {
      setScreen('anonymous');
      setWorkLogs([]);
      return;
    }
    if (!response.ok) throw new Error('Не удалось загрузить список смен.');

    const data: { workLogs: WorkLogRow[] } = await response.json();
    setWorkLogs(data.workLogs);
    setScreen('authenticated');
  }

  useEffect(() => {
    let active = true;

    fetch('/api/work-logs', { cache: 'no-store' })
      .then(async (response) => {
        if (!active) return;
        if (response.status === 401) {
          setScreen('anonymous');
          return;
        }
        if (!response.ok) throw new Error('Не удалось подключиться к серверу.');
        const data: { workLogs: WorkLogRow[] } = await response.json();
        if (active) {
          setWorkLogs(data.workLogs);
          setScreen('authenticated');
        }
      })
      .catch(() => {
        if (active) {
          setError(
            'Не удалось связаться с сервером. Проверьте, что приложение запущено.',
          );
          setScreen('anonymous');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? 'Не удалось войти.');
      }

      setPassword('');
      await loadWorkLogs();
      setNotice('Вы вошли в систему.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось войти.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateWorkLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');

    if (Boolean(actualStart) !== Boolean(actualEnd)) {
      setError(
        'Укажите оба фактических времени или оставьте оба поля пустыми.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/work-logs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          shiftDate: `${shiftDate}T00:00:00.000Z`,
          plannedStartTime: toUtcIso(shiftDate, plannedStart),
          plannedEndTime: toUtcIso(shiftDate, plannedEnd),
          ...(actualStart && actualEnd
            ? {
                actualStartTime: toUtcIso(shiftDate, actualStart),
                actualEndTime: toUtcIso(shiftDate, actualEnd),
              }
            : {}),
        }),
      });

      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error ?? 'Не удалось сохранить смену.');

      await loadWorkLogs();
      setActualStart('');
      setActualEnd('');
      setNotice(
        `Смена сохранена. Расчётное время: ${formatDuration(data.workedMinutes)}.`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Не удалось сохранить смену.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setSubmitting(true);
    setError('');
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setWorkLogs([]);
      setScreen('anonymous');
      setNotice('Вы вышли из системы.');
    } finally {
      setSubmitting(false);
    }
  }

  if (screen === 'checking') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 text-sm text-slate-500">
        Проверяем сессию…
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-teal-700 uppercase">
              ShiftTrack Pro
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
              Учёт рабочего времени
            </h1>
          </div>
          {screen === 'authenticated' && (
            <button
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              disabled={submitting}
              onClick={handleLogout}
              type="button"
            >
              Выйти
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        {(error || notice) && (
          <div
            aria-live="polite"
            className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
              error
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-teal-200 bg-teal-50 text-teal-800'
            }`}
          >
            {error || notice}
          </div>
        )}

        {screen === 'anonymous' ? (
          <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <p className="text-sm font-medium text-teal-700">
              Добро пожаловать
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">
              Войдите в аккаунт
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Используйте учётную запись, созданную для локального тестирования
              проекта.
            </p>
            <form className="mt-7 space-y-5" onSubmit={handleLogin}>
              <label className="block text-sm font-medium text-slate-700">
                Email
                <input
                  autoComplete="email"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 transition outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Пароль
                <input
                  autoComplete="current-password"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 transition outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type="password"
                  value={password}
                />
              </label>
              <button
                className="w-full rounded-lg bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={submitting}
                type="submit"
              >
                {submitting ? 'Входим…' : 'Войти'}
              </button>
            </form>
          </section>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div>
                <p className="text-sm font-medium text-teal-700">
                  Новая запись
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                  Добавить смену
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  После сохранения система рассчитает рабочее время и
                  сверхурочные.
                </p>
              </div>

              <form className="mt-7 space-y-5" onSubmit={handleCreateWorkLog}>
                <label className="block text-sm font-medium text-slate-700">
                  Дата смены
                  <input
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                    onChange={(event) => setShiftDate(event.target.value)}
                    required
                    type="date"
                    value={shiftDate}
                  />
                </label>

                <fieldset>
                  <legend className="text-sm font-medium text-slate-700">
                    Плановое время
                  </legend>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <label className="text-xs text-slate-500">
                      Начало
                      <input
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                        onChange={(event) =>
                          setPlannedStart(event.target.value)
                        }
                        required
                        type="time"
                        value={plannedStart}
                      />
                    </label>
                    <label className="text-xs text-slate-500">
                      Окончание
                      <input
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                        onChange={(event) => setPlannedEnd(event.target.value)}
                        required
                        type="time"
                        value={plannedEnd}
                      />
                    </label>
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="text-sm font-medium text-slate-700">
                    Фактическое время
                  </legend>
                  <p className="mt-1 text-xs text-slate-500">
                    Необязательно. Заполните оба поля или оставьте пустыми.
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <label className="text-xs text-slate-500">
                      Начало
                      <input
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                        onChange={(event) => setActualStart(event.target.value)}
                        type="time"
                        value={actualStart}
                      />
                    </label>
                    <label className="text-xs text-slate-500">
                      Окончание
                      <input
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                        onChange={(event) => setActualEnd(event.target.value)}
                        type="time"
                        value={actualEnd}
                      />
                    </label>
                  </div>
                </fieldset>

                <button
                  className="w-full rounded-lg bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={submitting}
                  type="submit"
                >
                  {submitting ? 'Сохраняем…' : 'Сохранить смену'}
                </button>
              </form>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-teal-700">История</p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                    Ваши смены
                  </h2>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600">
                  {workLogs.length}
                </span>
              </div>

              {workLogs.length === 0 ? (
                <div className="mt-8 rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center">
                  <p className="font-medium text-slate-700">Записей пока нет</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Создайте первую смену с помощью формы.
                  </p>
                </div>
              ) : (
                <ul className="mt-6 space-y-3">
                  {workLogs.map((workLog) => (
                    <li
                      className="rounded-xl border border-slate-200 p-4"
                      key={workLog.id}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {formatShiftDate(workLog.workDate)}
                          </p>
                          <p className="mt-1 text-sm text-slate-500">
                            {formatTime(
                              workLog.actualStartTime ??
                                workLog.plannedStartTime,
                            )}
                            {' – '}
                            {formatTime(
                              workLog.actualEndTime ?? workLog.plannedEndTime,
                            )}
                          </p>
                        </div>
                        <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
                          {statusLabels[workLog.status]}
                        </span>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                        <span className="text-slate-500">Отработано</span>
                        <span className="font-semibold text-slate-900">
                          {formatDuration(workLog.workedMinutes)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-5 text-xs leading-5 text-slate-400">
                Показаны последние 100 смен. Расчёт следует базовым правилам
                проекта и пока не учитывает все отраслевые соглашения.
              </p>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

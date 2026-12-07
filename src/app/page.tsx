'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { FormEvent } from 'react';
import { getMessages, isLocale, localeNames, locales } from './translations';
import type { Locale, Messages } from './translations';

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
type Feedback = { key: keyof Messages; duration?: string };

const localeTags: Record<Locale, string> = {
  fi: 'fi-FI',
  sv: 'sv-SE',
  en: 'en-GB',
  ru: 'ru-RU',
};

const statusMessageKeys: Record<WorkLogRow['status'], keyof Messages> = {
  DRAFT: 'statusDraft',
  SUBMITTED: 'statusSubmitted',
  APPROVED: 'statusApproved',
  REJECTED: 'statusRejected',
};

const localeChangeEvent = 'shifttrack-locale-change';

function subscribeToLocale(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener(localeChangeEvent, listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(localeChangeEvent, listener);
  };
}

function getStoredLocale(): Locale {
  try {
    const storedLocale = window.localStorage.getItem('shifttrack-locale');
    return isLocale(storedLocale) ? storedLocale : 'fi';
  } catch {
    return 'fi';
  }
}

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

function formatShiftDate(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(localeTags[locale], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

function formatTime(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(localeTags[locale], {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatDuration(minutes: number | null, messages: Messages) {
  if (minutes === null) return messages.durationUnavailable;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  const parts = [`${hours} ${messages.hoursShort}`];
  if (remainder) parts.push(`${remainder} ${messages.minutesShort}`);
  return parts.join(' ');
}

export default function Home() {
  const locale = useSyncExternalStore<Locale>(
    subscribeToLocale,
    getStoredLocale,
    (): Locale => 'fi',
  );
  const [screen, setScreen] = useState<ScreenState>('checking');
  const [workLogs, setWorkLogs] = useState<WorkLogRow[]>([]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shiftDate, setShiftDate] = useState(localDateValue);
  const [plannedStart, setPlannedStart] = useState('07:00');
  const [plannedEnd, setPlannedEnd] = useState('15:30');
  const [actualStart, setActualStart] = useState('');
  const [actualEnd, setActualEnd] = useState('');
  const [error, setError] = useState<keyof Messages | null>(null);
  const [notice, setNotice] = useState<Feedback | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const messages = getMessages(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  async function loadWorkLogs() {
    const response = await fetch('/api/work-logs', { cache: 'no-store' });
    if (response.status === 401) {
      setScreen('anonymous');
      setWorkLogs([]);
      return;
    }
    if (!response.ok) throw new Error('workLogsLoadFailed');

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
        if (!response.ok) throw new Error('serverUnavailable');
        const data: { workLogs: WorkLogRow[] } = await response.json();
        if (active) {
          setWorkLogs(data.workLogs);
          setScreen('authenticated');
        }
      })
      .catch(() => {
        if (active) {
          setError('serverUnavailable');
          setScreen('anonymous');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        setError(
          response.status === 400
            ? 'invalidLoginInput'
            : response.status === 401
              ? 'invalidCredentials'
              : 'loginFailed',
        );
        return;
      }

      setPassword('');
      await loadWorkLogs();
      setNotice({ key: 'loggedIn' });
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message === 'workLogsLoadFailed'
          ? 'workLogsLoadFailed'
          : 'loginFailed',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateWorkLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (Boolean(actualStart) !== Boolean(actualEnd)) {
      setError('actualTimesRequired');
      return;
    }
    if (plannedEnd <= plannedStart || (actualEnd && actualEnd <= actualStart)) {
      setError('endAfterStart');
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
      if (!response.ok) {
        setError(
          response.status === 400
            ? 'invalidShiftData'
            : response.status === 422
              ? 'endAfterStart'
              : 'saveFailed',
        );
        return;
      }

      await loadWorkLogs();
      setActualStart('');
      setActualEnd('');
      setNotice({
        key: 'shiftSaved',
        duration: formatDuration(data.workedMinutes, messages),
      });
    } catch {
      setError('saveFailed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('logoutFailed');
      setWorkLogs([]);
      setScreen('anonymous');
      setNotice({ key: 'loggedOut' });
    } catch {
      setError('logoutFailed');
    } finally {
      setSubmitting(false);
    }
  }

  if (screen === 'checking') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 text-sm text-slate-500">
        {messages.checkingSession}
      </main>
    );
  }

  const feedbackText = error
    ? messages[error]
    : notice
      ? messages[notice.key].replace('{duration}', notice.duration ?? '')
      : '';

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-teal-700 uppercase">
              ShiftTrack Pro
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
              {messages.appHeading}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <label className="sr-only" htmlFor="locale">
              {messages.language}
            </label>
            <select
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              id="locale"
              onChange={(event) => {
                if (isLocale(event.target.value)) {
                  window.localStorage.setItem(
                    'shifttrack-locale',
                    event.target.value,
                  );
                  window.dispatchEvent(new Event(localeChangeEvent));
                }
                setError(null);
                setNotice(null);
              }}
              value={locale}
            >
              {locales.map((option) => (
                <option key={option} value={option}>
                  {localeNames[option]}
                </option>
              ))}
            </select>
            {screen === 'authenticated' && (
              <button
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                disabled={submitting}
                onClick={handleLogout}
                type="button"
              >
                {messages.logout}
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        {feedbackText && (
          <div
            aria-live="polite"
            className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
              error
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-teal-200 bg-teal-50 text-teal-800'
            }`}
          >
            {feedbackText}
          </div>
        )}

        {screen === 'anonymous' ? (
          <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <p className="text-sm font-medium text-teal-700">
              {messages.welcome}
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">
              {messages.loginTitle}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {messages.loginDescription}
            </p>
            <form className="mt-7 space-y-5" onSubmit={handleLogin}>
              <label className="block text-sm font-medium text-slate-700">
                {messages.email}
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
                {messages.password}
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
                {submitting ? messages.loggingIn : messages.login}
              </button>
            </form>
          </section>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div>
                <p className="text-sm font-medium text-teal-700">
                  {messages.newEntry}
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                  {messages.addShift}
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  {messages.calculationDescription}
                </p>
              </div>

              <form className="mt-7 space-y-5" onSubmit={handleCreateWorkLog}>
                <label className="block text-sm font-medium text-slate-700">
                  {messages.shiftDate}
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
                    {messages.plannedTime}
                  </legend>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <label className="text-xs text-slate-500">
                      {messages.start}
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
                      {messages.end}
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
                    {messages.actualTime}
                  </legend>
                  <p className="mt-1 text-xs text-slate-500">
                    {messages.actualOptional}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <label className="text-xs text-slate-500">
                      {messages.start}
                      <input
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                        onChange={(event) => setActualStart(event.target.value)}
                        type="time"
                        value={actualStart}
                      />
                    </label>
                    <label className="text-xs text-slate-500">
                      {messages.end}
                      <input
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                        onChange={(event) => setActualEnd(event.target.value)}
                        type="time"
                        value={actualEnd}
                      />
                    </label>
                  </div>
                </fieldset>

                <p className="text-xs leading-5 text-slate-400">
                  {messages.overnightNotSupported}
                </p>
                <button
                  className="w-full rounded-lg bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={submitting}
                  type="submit"
                >
                  {submitting ? messages.saving : messages.saveShift}
                </button>
              </form>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-teal-700">
                    {messages.history}
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                    {messages.yourShifts}
                  </h2>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600">
                  {workLogs.length}
                </span>
              </div>

              {workLogs.length === 0 ? (
                <div className="mt-8 rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center">
                  <p className="font-medium text-slate-700">
                    {messages.noRecords}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    {messages.createFirst}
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
                            {formatShiftDate(workLog.workDate, locale)}
                          </p>
                          <p className="mt-1 text-sm text-slate-500">
                            {formatTime(
                              workLog.actualStartTime ??
                                workLog.plannedStartTime,
                              locale,
                            )}
                            {' – '}
                            {formatTime(
                              workLog.actualEndTime ?? workLog.plannedEndTime,
                              locale,
                            )}
                          </p>
                        </div>
                        <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
                          {messages[statusMessageKeys[workLog.status]]}
                        </span>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                        <span className="text-slate-500">
                          {messages.worked}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {formatDuration(workLog.workedMinutes, messages)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-5 text-xs leading-5 text-slate-400">
                {messages.last100}
              </p>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

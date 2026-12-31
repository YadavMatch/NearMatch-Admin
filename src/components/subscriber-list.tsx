'use client';
import { useState } from 'react';
import type { SubscriberRow as Row } from '@/lib/portal-data';

const hour = 3600000;
const dates = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
function date(value: string | null) {
  return value && Number.isFinite(Date.parse(value))
    ? dates.format(new Date(value)) + ' IST'
    : 'Not recorded';
}
const end = (row: Row) => Date.parse(row.expiresAt || '') || Infinity;
export function due(row: Row, now: number, days: number) {
  return row.status === 'active' && end(row) > now && end(row) <= now + days * 24 * hour;
}
function remaining(ms: number) {
  if (ms < hour) return Math.ceil(ms / 60000) + ' min left';
  const h = Math.ceil(ms / hour);
  return h < 24 ? h + 'h left' : Math.floor(h / 24) + 'd ' + (h % 24) + 'h left';
}
export function SubscriberList({
  rows,
  now,
  initialSoon,
}: {
  rows: Row[];
  now: number;
  initialSoon: boolean;
}) {
  const [filter, setFilter] = useState(initialSoon ? '7' : 'active');
  const [query, search] = useState('');
  const [page, change] = useState(0);
  const [store, setStore] = useState('');
  const options = [
    ['active', 'Active'],
    ['1', 'Within 24h'],
    ['3', '3 days'],
    ['7', '7 days'],
    ['30', '30 days'],
    ['expired', 'Expired'],
    ['free', 'Free'],
    ['all', 'All'],
  ];
  const needle = query.trim().toLowerCase();
  const matches = rows.filter(
    (r) =>
      (!store || store === r.store) &&
      [r.name, r.userId].some((v) => v.toLowerCase().includes(needle)),
  );
  const groups = options.map(([key, label]) => ({
    key,
    label,
    list: matches.filter((r) => key === 'all' || r.status === key || due(r, now, Number(key))),
  }));
  const list = groups
    .find((g) => g.key === filter)!
    .list.sort(
      (a, b) =>
        Number(b.status === 'active') - Number(a.status === 'active') ||
        (filter === 'expired' ? end(b) - end(a) : end(a) - end(b)) ||
        a.name.localeCompare(b.name),
    );
  const last = Math.max(0, Math.ceil(list.length / 20) - 1),
    current = Math.min(last, page);
  return (
    <section className="eng-card rounded-2xl p-4 sm:p-6 space-y-4">
      <h2 className="font-semibold">Subscribers & expiry dates</h2>
      <p className="text-xs text-zinc-400">
        Upcoming terms appear first. Plans may renew automatically. All dates use India time.
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          aria-label="Search subscribers"
          placeholder="Search name or user ID"
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/25 p-3"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            change(0);
          }}
        />
        <select
          aria-label="Store"
          className="bg-zinc-900 p-2 rounded-xl text-sm"
          value={store}
          onChange={(e) => {
            setStore(e.target.value);
            change(0);
          }}
        >
          <option value="">All stores</option>
          {Array.from(new Set(rows.map((r) => r.store))).map(
            (s) => s && <option key={s}>{s}</option>,
          )}
        </select>
      </div>
      <div className="flex flex-wrap gap-2">
        {groups.map((g) => (
          <button
            key={g.key}
            aria-pressed={filter === g.key}
            onClick={() => {
              setFilter(g.key);
              change(0);
            }}
            className={
              'px-3 py-2 rounded-full text-xs ' +
              (filter === g.key
                ? 'bg-[#d1674a] text-black font-semibold'
                : 'bg-white/5 text-zinc-300')
            }
          >
            {g.label} · {g.list.length}
          </button>
        ))}
      </div>
      {!list.length && (
        <p role="status" className="text-sm text-zinc-400">
          No accounts match this view.
        </p>
      )}
      {list.slice(current * 20, current * 20 + 20).map((r) => (
        <article
          key={r.userId}
          className="grid gap-3 lg:grid-cols-3 border-t border-white/10 py-4 text-sm"
        >
          <div className="min-w-0">
            <strong className="break-words">{r.name || 'Unnamed profile'}</strong>
            <p className="capitalize text-zinc-300">
              {r.tier} · {r.store || 'No store'}
            </p>
            <p className="break-all font-mono text-xs text-zinc-400 mt-1">{r.userId}</p>
          </div>
          <div>
            <p
              className={
                due(r, now, 7)
                  ? 'text-amber-300 font-semibold'
                  : r.status === 'active'
                    ? 'text-emerald-300'
                    : 'text-zinc-400'
              }
            >
              {r.status === 'active' ? 'Active' : r.status === 'expired' ? 'Expired' : 'Free'}
              {r.status === 'active' && Number.isFinite(end(r)) && end(r) > now
                ? ' · ' + remaining(end(r) - now)
                : ''}
            </p>
            {r.tier === 'premium' && (
              <p>
                {r.status === 'expired' ? 'Ended' : 'Term ends'} · {date(r.expiresAt)}
              </p>
            )}
          </div>
          <div className="text-xs text-zinc-400 space-y-1">
            <p>First start · {date(r.startedAt)}</p>
            <p>
              Net sales ·{' '}
              {r.revenueInr.toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}
            </p>
            <p>Updated · {date(r.updatedAt)}</p>
          </div>
        </article>
      ))}
      {last > 0 && (
        <div className="flex justify-between text-sm">
          <button disabled={!current} onClick={() => change(current - 1)}>
            Previous
          </button>
          {current + 1} / {last + 1}
          <button disabled={current === last} onClick={() => change(current + 1)}>
            Next
          </button>
        </div>
      )}
    </section>
  );
}

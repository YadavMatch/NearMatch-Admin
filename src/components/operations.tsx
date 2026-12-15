'use client';
import { useState, useEffect } from 'react';
import type { SubscriberRow } from '@/lib/portal-data';
const card = 'eng-card rounded-2xl p-6 space-y-4 text-sm text-zinc-300';
const btn =
  'rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-orange-200 disabled:opacity-40 hover:border-orange-400';
const input = 'min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 p-2 text-sm';
async function request(path: string, body?: object) {
  const res = await fetch(
    '/api/' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : { cache: 'no-store' },
  );
  const data = await res.json();
  if (!res.ok) throw Error(data.error || 'Request failed');
  return data;
}
function useReport<T>(path: string) {
  const [data, set] = useState<T>();
  const [error, fail] = useState('');
  const [n, reload] = useState(0);
  useEffect(() => {
    let current = true;
    request(path)
      .then((v) => {
        if (current) {
          set(v);
          fail('');
        }
      })
      .catch((e) => {
        if (current) fail(e.message);
      });
    return () => {
      current = false;
    };
  }, [path, n]);
  return {
    data,
    refresh: () => reload((x) => x + 1),
    notice: error ? (
      <p role="alert" className="text-red-300">
        {error}{' '}
        <button className={btn} onClick={() => reload((x) => x + 1)}>
          Retry
        </button>
      </p>
    ) : !data ? (
      <p>Loading…</p>
    ) : null,
  };
}
function Bars({ values }: { values: Record<string, number> }) {
  const list = Object.entries(values).sort(([a], [b]) => b.localeCompare(a));
  const max = Math.max(1, ...list.map(([, v]) => Math.abs(v)));
  return (
    <div className="max-h-64 space-y-2 overflow-auto font-mono text-xs">
      {list.length ? (
        list.map(([d, v]) => (
          <div key={d} className="flex items-center gap-3">
            <span className="w-24">{d}</span>
            <div className="flex-1 rounded bg-zinc-900">
              <div
                className={'h-2 rounded ' + (v < 0 ? 'bg-red-400' : 'bg-orange-400')}
                style={{ width: (Math.abs(v) * 100) / max + '%' }}
              />
            </div>
            <span className="w-24 text-right">
              {v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </span>
          </div>
        ))
      ) : (
        <p>No recorded activity yet.</p>
      )}
    </div>
  );
}
export function Revenue({ days }: { days: Record<string, number> }) {
  const [monthly, toggle] = useState(false);
  const values: Record<string, number> = {};
  for (const [d, v] of Object.entries(days)) {
    const key = monthly ? d.slice(0, 7) : d;
    values[key] = (values[key] ?? 0) + v;
  }
  return (
    <section className={card}>
      <div className="flex justify-between">
        <h3>Recorded INR sales less refunds · IST</h3>
        <button className={btn} onClick={() => toggle(!monthly)}>
          Show {monthly ? 'days' : 'months'}
        </button>
      </div>
      <Bars values={values} />
      <p className="text-xs text-zinc-400">
        All recorded INR transactions since tracking began. Excludes sandbox purchases and other
        currencies. Before store fees and taxes.
      </p>
    </section>
  );
}
type Day = {
  day: string;
  first_units: number;
  repeat_units: number;
  countries: Record<string, number>;
};
export function Sales() {
  const { data, notice, refresh } = useReport<{ data: Day[]; missing: number }>('store');
  let first = 0,
    repeat = 0;
  const countries: Record<string, number> = {},
    daily: Record<string, number> = {};
  for (const row of data?.data ?? []) {
    first += row.first_units;
    repeat += row.repeat_units;
    daily[row.day] = row.first_units + row.repeat_units;
    for (const [c, n] of Object.entries(row.countries)) countries[c] = (countries[c] ?? 0) + n;
  }
  return (
    <section className={card}>
      <div className="flex justify-between">
        <h3>Downloads since launch · 10 Dec 2026</h3>
        <button className={btn} onClick={refresh}>
          Check reports
        </button>
      </div>
      {notice}
      {data && (
        <>
          <p className="text-2xl text-white">
            {first + repeat} reported · {first} first-time · {repeat} repeat
          </p>
          <p>
            {data.data.length} daily reports accounted for · {data.missing} pending or unavailable
          </p>
          <Bars values={daily} />
          <h4>By storefront country</h4>
          <Bars values={countries} />
        </>
      )}
    </section>
  );
}
export function Builds() {
  const { notice, data } = useReport<{ versions: string[][]; builds: string[][] }>(
    'store?builds=1',
  );
  return (
    <section className={card + ' lg:col-span-2'}>
      <h3>iOS releases and builds</h3>
      {notice}
      {data && (
        <div className="grid gap-6 md:grid-cols-2">
          {[data.versions, data.builds].map((items, i) => (
            <div key={i}>
              <h4 className="mb-2 text-zinc-400">{i ? 'Uploaded builds' : 'App Store versions'}</h4>
              {items.map(([v, state, date]) => (
                <div key={date + v} className="flex justify-between gap-3 py-1 text-xs">
                  <span>{v}</span>
                  <span>{state?.replaceAll('_', ' ')}</span>
                  <span>{date?.slice(0, 10)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <a
          className={btn}
          href="https://appstoreconnect.apple.com/apps/6840116941/distribution"
          target="_blank"
          rel="noreferrer"
        >
          Review and publish on Apple ↗
        </a>
        <a
          className={btn}
          href="https://expo.dev/accounts/nearmatch.in2010/projects/nearmatch-rebuild/workflows"
          target="_blank"
          rel="noreferrer"
        >
          Run mobile workflows ↗
        </a>
        <a
          className={btn}
          href="https://vercel.com/yfor2890-4402s-projects/nearmatch-admin/deployments"
          target="_blank"
          rel="noreferrer"
        >
          Deployments and rollback ↗
        </a>
      </div>
    </section>
  );
}
export function Reply({ id }: { id: string }) {
  const [reply, set] = useState(''),
    [message, feedback] = useState(''),
    [busy, lock] = useState(false);
  return (
    <details>
      <summary className="cursor-pointer text-xs text-orange-200">Respond publicly</summary>
      <textarea
        className={input + ' w-full my-2'}
        value={reply}
        onChange={(e) => set(e.target.value)}
        maxLength={5970}
      />
      <button
        className={btn}
        disabled={!reply.trim() || busy}
        onClick={async () => {
          if (!confirm('Submit this public response to Apple?')) return;
          lock(true);
          try {
            await request('store', { id, reply });
            feedback('Submitted to Apple');
            set('');
          } catch (e) {
            feedback(String(e));
          } finally {
            lock(false);
          }
        }}
      >
        Submit reply
      </button>
      <p>{message}</p>
    </details>
  );
}
export function Moderation({ members }: { members: SubscriberRow[] }) {
  const [page, go] = useState(0),
    [id, choose] = useState(''),
    [action, change] = useState('suspend'),
    [reason, set] = useState(''),
    [msg, feedback] = useState(''),
    [busy, lock] = useState(false);
  const { data, notice, refresh } = useReport<
    { action: string; subject: string; created_at: string; reason: string }[]
  >('members?page=' + page);
  return (
    <section className={card}>
      <h3>Member access</h3>
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Member"
          className={input}
          value={id}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Select member</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.name} · {m.userId.slice(0, 8)}
            </option>
          ))}
        </select>
        <select
          aria-label="Action"
          className={input}
          value={action}
          onChange={(e) => change(e.target.value)}
        >
          <option value="suspend">Suspend login for 7 days</option>
          <option value="ban">Ban login</option>
          <option value="restore">Restore login</option>
          <option value="delete">Permanently delete account and photos</option>
        </select>
        <input
          className={input}
          placeholder="Required reason"
          value={reason}
          onChange={(e) => set(e.target.value)}
        />
        <button
          disabled={!id || !reason.trim() || busy}
          className={btn}
          onClick={async () => {
            const code = action + ' ' + id.slice(0, 8);
            if (
              prompt(
                (action === 'delete' ? 'Permanent deletion cannot be undone. ' : '') +
                  'Confirm for ' +
                  members.find((m) => m.userId === id)?.name +
                  ' by typing ' +
                  code,
              ) !== code
            )
              return;
            lock(true);
            try {
              await request('members', { id, action, reason, confirm: code });
              feedback('Action recorded.');
              set('');
              choose('');
              refresh();
              if (action === 'delete') location.reload();
            } catch (e) {
              feedback(String(e));
            } finally {
              lock(false);
            }
          }}
        >
          Review action
        </button>
      </div>
      <p className="text-xs text-zinc-400">
        Login restrictions prevent new sign-ins. Existing sessions may last until their access
        tokens expire.
      </p>
      <p role="status">{msg}</p>
      <h4>Moderation history</h4>
      {notice}
      {data?.length === 0 && <p>No recorded actions.</p>}
      {data?.map((m, i) => (
        <p key={i} className="text-xs">
          {m.created_at.slice(0, 16)} UTC · {m.subject.slice(0, 8)} · {m.action} · {m.reason}
        </p>
      ))}
      <button disabled={!page} className={btn} onClick={() => go(page - 1)}>
        Newer
      </button>{' '}
      <button disabled={data?.length !== 30} className={btn} onClick={() => go(page + 1)}>
        Older
      </button>
    </section>
  );
}

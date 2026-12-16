'use client';
import { useState, useEffect } from 'react';
type Idea = {
  name: string;
  market: string;
  signal: string;
  test: string;
  measure: string;
  source: string;
  url: string;
};
type Brief = {
  method?: string;
  created_at: string;
  title: string;
  summary: string;
  report_date: string;
  ideas: Idea[];
};
type Release = {
  app_id: number;
  market: string;
  title: string;
  version: string;
  notes: string;
  released: string;
};
type Report = {
  briefs: Brief[];
  metrics: { eligible: number; replied: number };
  scan?: { markets: string[]; apps: number; scanned: string };
  apps: Release[];
};
const box = 'eng-card rounded-2xl p-5 md:p-6 space-y-4';
const select =
  'bg-zinc-950 border border-zinc-700 rounded-lg text-xs px-3 py-2 text-zinc-200 max-w-full';
const label = 'text-xs uppercase tracking-widest text-orange-300 font-mono';
export function Growth() {
  const [report, set] = useState<Report>(),
    [error, fail] = useState(false),
    [market, filter] = useState(''),
    [date, pick] = useState(''),
    [search, query] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () =>
      fetch('/api/growth', { cache: 'no-store', signal: controller.signal })
        .then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        })
        .then((data) => {
          set(data);
          fail(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) fail(true);
        });
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 60000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      controller.abort();
    };
  }, []);
  if (!report)
    return (
      <section className={box}>
        {error
          ? 'Research unavailable. Refresh the dashboard to retry.'
          : 'Loading market research…'}
      </section>
    );
  const { scan, metrics, briefs, apps } = report;
  const brief = briefs.find((b) => b.report_date === date) ?? briefs[0];
  const seen = new Set<number>();
  const rows = apps.filter((a) => {
    if (
      (market && a.market !== market) ||
      seen.has(a.app_id) ||
      !a.title.toLowerCase().includes(search.toLowerCase())
    )
      return false;
    seen.add(a.app_id);
    return true;
  });
  return (
    <div className="space-y-6 text-sm text-zinc-300">
      <div className="grid gap-4 md:grid-cols-3">
        {[
          ['Distinct listings', scan?.apps ?? '—', 'Last successful scan'],
          [
            'Markets checked',
            scan ? scan.markets.length + ' / 12' : '—',
            scan?.scanned
              ? new Date(scan.scanned).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) +
                ' IST'
              : 'Awaiting first scan',
          ],
          [
            'First-week conversations',
            metrics.replied + ' / ' + metrics.eligible,
            'Joined 7–35 days ago · active profiles',
          ],
        ].map(([title, value, caption]) => (
          <div key={title} className={box}>
            <p className={label}>{title}</p>
            <p className="text-3xl tabular-nums text-white">{value}</p>
            <p className="text-xs text-zinc-400">{caption}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-zinc-400">
        A conversation counts once per profile when both members send a message in the same match
        within seven days of signup. Only aggregate counts are shown.
      </p>
      {brief && (
        <section className={box}>
          <div className="flex flex-wrap justify-between items-center gap-2">
            <p className={label}>Growth brief · {brief.report_date}</p>
            <select
              aria-label="Research history"
              className={select}
              value={brief.report_date}
              onChange={(e) => pick(e.target.value)}
            >
              {briefs.map((b) => (
                <option key={b.report_date}>{b.report_date}</option>
              ))}
            </select>
          </div>
          <p className="text-xs text-zinc-400">
            {brief.method === 'ai'
              ? 'Cloud research'
              : brief.method === 'fallback'
                ? 'Fallback brief'
                : 'Research archive'}{' '}
            · {new Date(brief.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
            · Scheduled daily at 9 AM IST
          </p>
          {error && <p role="alert">Refresh failed. Showing the last saved brief.</p>}
          <h2 className="text-2xl font-semibold text-white">{brief.title}</h2>
          <p className="max-w-3xl leading-relaxed">{brief.summary}</p>
          {brief.ideas.map((idea, i) => (
            <details
              key={brief.report_date + i}
              open={i === 0}
              className="border-t border-zinc-800 py-3"
            >
              <summary className="cursor-pointer font-semibold text-zinc-100">
                <span className="text-orange-300 mr-3">{String(i + 1).padStart(2, '0')}</span>
                {idea.name}
                <span className="ml-3 text-xs font-normal text-zinc-400">{idea.market}</span>
              </summary>
              <div className="space-y-3 max-w-3xl mt-4 leading-relaxed">
                <p>{idea.signal}</p>
                <p>
                  <strong className="text-white">Experiment </strong>
                  {idea.test}
                </p>
                <p>
                  <strong className="text-white">Measure </strong>
                  {idea.measure}
                </p>
                {idea.url.startsWith('https://') && (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={idea.url}
                    className="inline-block text-orange-300 underline underline-offset-4"
                  >
                    {idea.source} ↗
                  </a>
                )}
              </div>
            </details>
          ))}
        </section>
      )}
      <section className={box}>
        <h2 className="text-lg font-semibold text-white">Worldwide release watch</h2>
        <p className="text-xs leading-relaxed text-zinc-400">
          A daily sample of Apple search results for dating and related social apps. Developer notes
          can be generic. A version change alone does not confirm a new feature.
        </p>
        <div className="flex flex-wrap gap-3">
          <input
            aria-label="Search apps"
            className={select}
            placeholder="Search apps"
            value={search}
            onChange={(e) => query(e.target.value)}
          />
          <select
            aria-label="Storefront"
            className={select}
            value={market}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All storefronts</option>
            {Array.from(new Set(apps.map((a) => a.market)))
              .sort()
              .map((m) => (
                <option key={m} value={m}>
                  {new Intl.DisplayNames(['en'], { type: 'region' }).of(m.toUpperCase())}
                </option>
              ))}
          </select>
        </div>
        <div className="max-h-[32rem] overflow-y-auto divide-y divide-zinc-800">
          {!rows.length && <p>No listings match this filter.</p>}
          {rows.map((a) => (
            <article key={a.app_id} className="space-y-1 py-4">
              <a
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-white hover:text-orange-300"
                href={'https://apps.apple.com/' + a.market + '/app/id' + a.app_id}
              >
                {a.title} ↗
              </a>
              <p className="text-xs font-mono text-orange-300">
                {a.market.toUpperCase()} · v{a.version} · {a.released.slice(0, 10)}
              </p>
              <p className="text-xs leading-relaxed text-zinc-400 break-words">
                {a.notes || 'No release notes provided.'}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

import { getSupabaseAdmin } from '@/lib/supabase';

type Source = { market: string; source: string; url: string; signal: string };
export const indiaDay = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);

async function news(country: string) {
  const query = new URLSearchParams({
    q: '("dating apps" OR "dating app") (launch OR feature OR safety OR growth) when:14d',
    hl: 'en-' + country,
    gl: country,
    ceid: country + ':en',
  });
  const r = await fetch('https://news.google.com/rss/search?' + query, {
    signal: AbortSignal.timeout(8500),
    cache: 'no-store',
  });
  if (!r.ok) return [];
  const xml = await r.text();
  const rows: Source[] = [];
  for (const part of xml.split('<item>').slice(1, 25)) {
    const extract = (field: string) =>
      part
        .split('<' + field + '>')[1]
        ?.split('</' + field + '>')[0]
        ?.replaceAll('&amp;', '&') ?? '';
    const url = extract('link'),
      title = extract('title'),
      date = Date.parse(extract('pubDate'));
    if (
      !url.startsWith('https://news.google.com/rss/articles/') ||
      !title ||
      !Number.isFinite(date) ||
      Date.now() - date > 15 * 86400000
    )
      continue;
    rows.push({
      market: country + ' news feed',
      source: 'News headline · ' + new Date(date).toISOString().slice(0, 10),
      url,
      signal: title.slice(0, 220),
    });
    if (rows.length === 5) break;
  }
  return rows;
}
export async function prepareBrief(day: string) {
  const db = getSupabaseAdmin();
  if (!db) throw Error('No database');
  const prior = await db
    .from('growth_drafts')
    .select('method,published_at')
    .eq('day', day)
    .maybeSingle()
    .throwOnError();
  if (prior.data?.published_at || prior.data?.method === 'ai')
    return { status: 'already prepared' };
  const n = Math.floor(Date.parse(day) / 86400000);
  const country = ['US', 'GB', 'AU', 'ZA', 'SG', 'CA', 'AE', 'PH', 'NG', 'IE'][n % 10];
  const [india, abroad, apps, archive] = await Promise.all([
    news('IN').catch(() => []),
    news(country).catch(() => []),
    db
      .from('growth_releases')
      .select('market,app_id,title,version,released,notes')
      .gte('released', new Date(Date.now() - 21 * 86400000).toISOString())
      .order('released', { ascending: false })
      .limit(400),
    db
      .from('growth_briefs')
      .select('title,ideas')
      .order('report_date', { ascending: false })
      .limit(7),
  ]);
  const previous = (archive.data ?? []).flatMap((b) => b.ideas as { url: string; name: string }[]);
  const seen = new Set(previous.map((x) => x.url));
  const sources: Source[] = [];
  for (const row of [...india, ...abroad])
    if (!seen.has(row.url)) {
      sources.push(row);
      seen.add(row.url);
    }
  const ids = new Set<number>();
  for (const app of apps.data ?? []) {
    if (
      ids.has(app.app_id) ||
      !app.notes ||
      app.notes.length < 55 ||
      !/feature|introduc|launch|verif|safety|profile|match|message|discover|introduc|conversation/i.test(
        app.notes,
      )
    )
      continue;
    const url = 'https://apps.apple.com/' + app.market + '/app/id' + app.app_id;
    if (seen.has(url)) continue;
    ids.add(app.app_id);
    sources.push({
      market: app.market.toUpperCase() + ' storefront',
      source: app.title + ' · ' + app.version + ' · ' + app.released.slice(0, 10),
      signal: 'Developer release notes · ' + app.notes.replace(/\s+/g, ' ').slice(0, 240),
      url,
    });
    if (ids.size >= 10) break;
  }
  const experiments = [
    [
      'Trust and photo verification, fake accounts, fraud and safety',
      'Explain verification at the moment of choice',
      'Show a plain-language badge explanation on the Bengaluru discovery screen for a week. Keep reporting and blocking visible to everyone.',
      'Compare first replies per match and reports per 100 matches. Collect no new identity documents.',
    ],
    [
      'Offline events, real life dating and meetups',
      'Start a small weekend activity group',
      'Test an opt-in Bengaluru board-game plan for adults in a public venue. Keep participant lists private.',
      'Count RSVPs and voluntary return visits. Do not store precise locations.',
    ],
    [
      'AI conversation starters and messaging',
      'Give matches a choice of introductions',
      'Offer three optional shared-interest questions. Members choose what to write and send.',
      'Compare reciprocal conversations within 48 hours. Count outcomes without reading messages.',
    ],
    [
      'Burnout, engagement, retention and ghosting',
      'Offer a quiet week',
      'Test a seven-day notification pause with an explicit choice to resume. Never reveal who is waiting for a response.',
      'Measure voluntary returns and opt-outs over two weeks.',
    ],
    [
      'New match filters, compatibility, intent and discovery',
      'Try an optional weekend preference',
      'Ask Bengaluru members to pick a broad interest for weekend discovery. Always allow skipping.',
      'Track first conversations and empty results. Avoid inferring sensitive preferences.',
    ],
    [
      'Friends, community invitations and referrals',
      'Try an invitation without contact uploads',
      'Offer an optional app-only link after onboarding. Keep profile details out of the preview.',
      'Compare completed signups per campaign link. Never import address books.',
    ],
    [
      'Dating subscriptions and premium prices',
      'Clarify the free experience',
      'Show what members can do for free before showing subscription features. Keep pricing consistent and renewal terms visible.',
      'Compare paywall exits, completed profiles and refunds. Use aggregate counts.',
    ],
    [
      'Profile improvements and personal prompts',
      'Test an optional local prompt',
      'Offer a short prompt about a favorite Bengaluru activity. Do not ask for a home address or exact venue.',
      'Compare completion and replies within seven days. Review only aggregate outcomes.',
    ],
    [
      'Marketing, organic growth, acquisition and app installs',
      'Test a Bengaluru-specific store page',
      'Compare a shared-interests screenshot with a general discovery screenshot using approved assets.',
      'Track store views and first downloads per variant. Use no real member photos.',
    ],
    [
      'Privacy controls, incognito and data sharing',
      'Make profile visibility easier to understand',
      'Test a preview of the public profile before opting into discovery. Keep the existing privacy controls available.',
      'Compare opt-in completion and subsequent visibility changes without collecting screen contents.',
    ],
  ];
  const sample = [
    ...sources.filter((s) => s.market.startsWith('IN')).slice(0, 3),
    ...sources
      .filter((s) => s.market.endsWith('news feed') && !s.market.startsWith('IN'))
      .slice(0, 3),
    ...sources
      .filter((s) => s.market.endsWith('storefront') && !s.market.startsWith('IN'))
      .slice(0, 4),
  ];
  let method = 'fallback',
    diagnostic: string | null = null;
  let scores: number[][] = [];
  if (sample.length) {
    try {
      const lines = experiments.map((x) => x[0]).concat(sample.map((x) => x.signal));
      const vectors: number[][] = [];
      const signal = AbortSignal.timeout(37000);
      for (let i = 0; i < lines.length; i += 5) {
        const batch = await Promise.all(
          lines.slice(i, i + 5).map(async (text) => {
            const result = await db.functions.invoke('growth-rank', {
              headers: { 'x-growth-proof': process.env.GROWTH_JOB_SECRET! },
              body: { text },
              signal,
            });
            const vector = result.data?.vector;
            if (result.error || !Array.isArray(vector) || vector.length !== 384)
              throw Error('rank_' + (result.error?.context?.status ?? 'invalid'));
            return vector as number[];
          }),
        );
        vectors.push(...batch);
      }
      scores = vectors
        .slice(experiments.length)
        .map((v) =>
          vectors
            .slice(0, experiments.length)
            .map((t) => v.reduce((sum, value, i) => sum + value * t[i], 0)),
        );
      method = 'ai';
    } catch (e) {
      diagnostic =
        e instanceof Error && /^rank_(invalid|\d+)$/.test(e.message)
          ? e.message
          : 'rank_unavailable';
    }
  } else diagnostic = 'no_new_sources';
  const choices = sample
    .flatMap((s, i) =>
      experiments.map(([topic, name, test, measure], j) => {
        const overlap = topic
          .toLowerCase()
          .split(/\W+/)
          .filter(
            (w) => w.length > 4 && w !== 'dating' && s.signal.toLowerCase().includes(w),
          ).length;
        const repeat = previous.findIndex((x) => x.name === name);
        const score =
          (scores[i]?.[j] ?? 0) + 0.05 * overlap - (repeat < 0 ? 0 : 0.14 / (1 + repeat));
        return { i, j, score, idea: { ...s, name, test, measure } };
      }),
    )
    .sort((a, b) => b.score - a.score);
  const ideas: (Source & { name: string; test: string; measure: string })[] = [];
  const taken = new Set<number>();
  for (const local of [true, false]) {
    const pick = choices.find((c) => c.idea.market.startsWith('IN') === local && !taken.has(c.j));
    if (pick) {
      ideas.push(pick.idea);
      taken.add(pick.j);
    }
  }
  if (!ideas.length) {
    const [, name, test, measure] = experiments[8];
    ideas.push({
      name,
      test,
      measure,
      source: 'Apple · Product page optimization',
      market: 'Bengaluru',
      signal: 'No fresh market evidence was available. Revisit the last acquisition test.',
      url: 'https://developer.apple.com/help/app-store-connect/create-product-page-optimization-tests/overview-of-product-page-optimization',
    });
  }
  const title = ideas[0].name;
  const summary =
    (method === 'ai' ? 'AI-ranked' : 'Fallback') +
    ' research for Bengaluru · ' +
    sample.length +
    ' fresh leads compared with a library of experiments. Headlines and release notes are leads, not proof of launch or impact. Test one idea at a time and show raw counts for small samples.';
  const values = {
    title,
    summary,
    ideas,
    method,
    diagnostic,
    evidence_count: sample.length,
    prepared_at: new Date().toISOString(),
  };
  if (prior.data)
    await db
      .from('growth_drafts')
      .update(values)
      .eq('day', day)
      .is('published_at', null)
      .eq('method', 'fallback')
      .throwOnError();
  else
    await db
      .from('growth_drafts')
      .insert({ day, ...values })
      .throwOnError();
  return { method, diagnostic, count: sample.length };
}

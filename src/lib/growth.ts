import { getSupabaseAdmin } from '@/lib/supabase';
const markets = {
  in: 'dating apps',
  us: 'dating',
  jp: 'マッチングアプリ',
  kr: '소개팅',
  br: 'namoro',
  gb: 'dating',
  fr: 'rencontre',
  za: 'dating',
  ae: 'dating',
  au: 'dating',
  de: 'dating',
  mx: 'citas',
};
type Listing = {
  trackId: number;
  trackName: string;
  currentVersionReleaseDate: string;
  version: string;
  releaseNotes?: string;
};

export async function scanMarkets() {
  const db = getSupabaseAdmin();
  if (!db) throw Error('Database unavailable');
  const today = new Date().toISOString().slice(0, 10);
  const found = new Set<number>(),
    covered: string[] = [];
  const entries = Object.entries(markets);
  for (let i = 0; i < entries.length; i += 4) {
    await Promise.allSettled(
      entries.slice(i, i + 4).map(async ([market, term]) => {
        const params = new URLSearchParams({
          media: 'software',
          entity: 'software',
          country: market,
          limit: '20',
          term,
        });
        const response = await fetch('https://itunes.apple.com/search?' + params, {
          signal: AbortSignal.timeout(9500),
          cache: 'no-store',
        });
        if (!response.ok) throw Error('Store unavailable');
        const apps: Listing[] = (await response.json()).results;
        const rows = apps
          .filter((x) => x.trackId && x.trackName && x.currentVersionReleaseDate && x.version)
          .map((x) => ({
            app_id: x.trackId,
            title: x.trackName.slice(0, 150),
            market,
            version: x.version,
            released: x.currentVersionReleaseDate,
            notes: (x.releaseNotes || '').slice(0, 800),
          }));
        if (!rows.length) return;
        const result = await db
          .from('growth_releases')
          .upsert(rows, { onConflict: 'app_id,market,version', ignoreDuplicates: true });
        if (result.error) throw Error('Storage unavailable');
        covered.push(market);
        rows.forEach((x) => found.add(x.app_id));
      }),
    );
  }
  if (!covered.length) throw Error('No listings retrieved');
  const record = {
    day: today,
    markets: covered.sort(),
    apps: found.size,
    scanned: new Date().toISOString(),
  };
  await db.from('growth_scans').upsert(record).throwOnError();
  return record;
}

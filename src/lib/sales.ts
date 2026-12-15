import { appleHistory } from '@/lib/appstore';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function syncSales() {
  const db = getSupabaseAdmin();
  if (!db) throw Error('Database unavailable');
  const start = Date.parse('2026-12-10T00:00:00Z');
  const dates = Array.from({ length: Math.floor((Date.now() - start) / 86400000) }, (_, i) =>
    new Date(start + i * 86400000).toISOString().slice(0, 10),
  );
  const previous = await db
    .from('admin_sales_days')
    .select('day,synced_at')
    .order('day', { ascending: false })
    .limit(365);
  if (previous.error) throw Error('Sales archive unavailable');
  const seen = new Map(previous.data.map((d) => [d.day, Date.parse(d.synced_at)]));
  const pending = dates
    .slice(-365)
    .reverse()
    .filter((d, i) => !seen.has(d) || (i < 7 && Date.now() - Number(seen.get(d)) > 21600000))
    .slice(0, 7);
  if (pending.length) {
    const reports = await appleHistory(pending);
    const records = reports.flatMap((r) =>
      'error' in r
        ? []
        : [
            {
              day: r.date,
              first_units: r.first,
              repeat_units: r.repeat,
              countries: r.countries,
              synced_at: new Date().toISOString(),
            },
          ],
    );
    if (records.length && (await db.from('admin_sales_days').upsert(records)).error)
      throw Error('Sales archive write failed');
  }
  const data = [];
  for (let i = 0; ; i += 500) {
    const page = await db
      .from('admin_sales_days')
      .select('day,first_units,repeat_units,countries')
      .order('day')
      .range(i, i + 499);
    if (page.error) throw Error('Sales archive unavailable');
    data.push(...page.data);
    if (page.data.length < 500) break;
  }
  return { data, missing: dates.length - data.length };
}

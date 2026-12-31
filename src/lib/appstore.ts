import { gunzipSync } from 'node:zlib';
import crypto from 'node:crypto';

export type AppStoreReview = {
  id: string;
  rating: number;
  title: string;
  body: string;
  reviewerNickname: string;
  territory: string;
  createdDate: string;
};

export type SalesDay = {
  date: string;
  first: number;
  repeat: number;
  countries: Record<string, number>;
};
export type AppStoreReviewsPayload = {
  downloads?: { date: string; first: number; repeat: number } | { error: string };
  configured: boolean;
  appId: string;
  averageRating: number | null;
  totalReviews: number;
  distribution: Record<number, number>;
  reviews: AppStoreReview[];
  error?: string;
};

function base64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function buildAscJwt(issuerId: string, keyId: string, privateKeyPem: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({
      iss: issuerId,
      iat: now,
      exp: now + 15 * 60,
      aud: 'appstoreconnect-v1',
    }),
  );
  const signingInput = `${header}.${payload}`;
  const signature = crypto.sign('sha256', Buffer.from(signingInput), {
    key: privateKeyPem,
    dsaEncoding: 'ieee-p1363',
  });
  return `${signingInput}.${base64Url(signature)}`;
}

export function isAppStoreApiConfigured(): boolean {
  return Boolean(
    process.env.ASC_ISSUER_ID?.trim() &&
    process.env.ASC_KEY_ID?.trim() &&
    process.env.ASC_PRIVATE_KEY_BASE64?.trim(),
  );
}

async function fetchDownloads(
  token: string,
  appId: string,
  requested?: string,
): Promise<SalesDay | { error: string }> {
  const vendor = process.env.ASC_VENDOR_NUMBER?.trim();
  if (!vendor) return { error: 'Missing Apple vendor number.' };
  const params = new URLSearchParams({
    'filter[vendorNumber]': vendor,
    'filter[frequency]': 'DAILY',
    'filter[reportType]': 'SALES',
    'filter[reportSubType]': 'SUMMARY',
    'filter[version]': '1_0',
  });
  try {
    const signal = AbortSignal.timeout(14000);
    let response: Response | undefined;
    for (let days = 1; days <= 7; days++) {
      const day = requested ?? new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
      params.set('filter[reportDate]', day);
      response = await fetch('https://api.appstoreconnect.apple.com/v1/salesReports?' + params, {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/a-gzip' },
        cache: 'no-store',
        signal,
      });
      if (requested || response.status !== 404) break;
      await response.body?.cancel();
    }
    if (requested && response?.status === 404) {
      const msg = (await response.json()).errors?.[0]?.detail || '';
      if (/no sales/i.test(msg)) return { date: requested, first: 0, repeat: 0, countries: {} };
      return { error: 'Awaiting report' };
    }
    if (!response || response.status === 404)
      return { error: 'Apple has no daily report for the past seven days.' };
    if (!response.ok)
      return { error: 'Apple sales report unavailable (HTTP ' + response.status + ')' };
    const bytes = Buffer.from(await response.arrayBuffer());
    const raw = bytes[0] === 31 ? gunzipSync(bytes) : bytes;
    const [header, ...rows] = raw.toString('utf8').trimEnd().split(/\r?\n/);
    const fields = header.split('\t');
    const [id, type, units, day] = [
      'Apple Identifier',
      'Product Type Identifier',
      'Units',
      'Begin Date',
    ].map((name) => fields.indexOf(name));
    if (Math.min(id, type, units, day) < 0 || !rows.length) throw Error();
    const date = rows[0].split('\t')[day];
    if (!date) throw Error();
    const countries: Record<string, number> = {};
    let first = 0,
      repeat = 0;
    for (const row of rows) {
      const values = row.split('\t');
      if (values[day] !== date) throw Error();
      if (values[id] !== appId) continue;
      const count = Number(values[units]);
      if (!Number.isInteger(count)) throw Error();
      if (count <= 0) continue;
      const country = values[fields.indexOf('Country Code')] || 'Unknown';
      if (['1', '1F', '1T', '3', '3F', '3T'].includes(values[type]))
        countries[country] = (countries[country] ?? 0) + count;
      if (['1', '1F', '1T'].includes(values[type])) first += count;
      if (['3', '3F', '3T'].includes(values[type])) repeat += count;
    }
    return { date, first, repeat, countries };
  } catch {
    return { error: 'Could not load the latest daily sales report.' };
  }
}

export async function fetchAppStoreReviews(): Promise<AppStoreReviewsPayload> {
  const appId = process.env.ASC_APP_ID?.trim() || '6840116941';
  const issuerId = process.env.ASC_ISSUER_ID?.trim();
  const keyId = process.env.ASC_KEY_ID?.trim();
  const keyBase64 = process.env.ASC_PRIVATE_KEY_BASE64?.trim();

  if (!issuerId || !keyId || !keyBase64) {
    return {
      configured: false,
      appId,
      averageRating: null,
      totalReviews: 0,
      distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      reviews: [],
    };
  }

  let downloads: AppStoreReviewsPayload['downloads'];
  try {
    const privateKeyPem = Buffer.from(keyBase64, 'base64').toString('utf8');
    const token = buildAscJwt(issuerId, keyId, privateKeyPem);
    const [sales, res] = await Promise.all([
      fetchDownloads(token, appId),
      fetch(
        `https://api.appstoreconnect.apple.com/v1/apps/${encodeURIComponent(appId)}/customerReviews?sort=-createdDate&limit=50`,
        {
          signal: AbortSignal.timeout(12000),
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        },
      ).catch(() => null),
    ]);
    downloads = sales;
    if (!res) throw Error('Reviews unavailable');
    if (!res.ok) {
      return {
        configured: true,
        downloads,
        appId,
        averageRating: null,
        totalReviews: 0,
        distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        reviews: [],
        error: `App Store Connect API returned HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as {
      data?: Array<{
        id: string;
        attributes?: {
          rating?: number;
          title?: string;
          body?: string;
          reviewerNickname?: string;
          territory?: string;
          createdDate?: string;
        };
      }>;
    };

    const reviews: AppStoreReview[] = (json.data ?? []).map((item) => ({
      id: item.id,
      rating: item.attributes?.rating ?? 0,
      title: item.attributes?.title ?? '',
      body: item.attributes?.body ?? '',
      reviewerNickname: item.attributes?.reviewerNickname ?? 'Anonymous',
      territory: item.attributes?.territory ?? 'IND',
      createdDate: item.attributes?.createdDate ?? '',
    }));

    const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let sum = 0;
    for (const r of reviews) {
      if (r.rating >= 1 && r.rating <= 5) {
        distribution[r.rating] = (distribution[r.rating] ?? 0) + 1;
        sum += r.rating;
      }
    }

    return {
      configured: true,
      downloads,
      appId,
      averageRating: reviews.length > 0 ? Number((sum / reviews.length).toFixed(2)) : null,
      totalReviews: reviews.length,
      distribution,
      reviews,
    };
  } catch (err) {
    return {
      configured: true,
      downloads,
      appId,
      averageRating: null,
      totalReviews: 0,
      distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      reviews: [],
      error: err instanceof Error ? err.message : 'Unable to reach App Store Connect API',
    };
  }
}

function appleSession() {
  const key = Buffer.from(process.env.ASC_PRIVATE_KEY_BASE64!, 'base64').toString();
  const token = buildAscJwt(process.env.ASC_ISSUER_ID!.trim(), process.env.ASC_KEY_ID!.trim(), key);
  return { token, appId: process.env.ASC_APP_ID?.trim() || '6840116941' };
}

export async function appleHistory(dates: string[]) {
  const { token, appId } = appleSession();
  return Promise.all(
    dates.map(async (date) => {
      const report = await fetchDownloads(token, appId, date);
      return 'error' in report ? { date, error: report.error } : { ...report, date };
    }),
  );
}

export async function appleAction(reviewId?: string, reply?: string) {
  const { token, appId } = appleSession();
  const request = async (path: string, body?: object) => {
    const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + path, {
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw Error('Apple returned HTTP ' + r.status);
    return (await r.json()).data;
  };
  if (reviewId && reply) {
    const recent = await request('apps/' + appId + '/customerReviews?sort=-createdDate&limit=50');
    if (!recent.some((x: { id: string }) => x.id === reviewId))
      throw Error('Refresh the review list before replying.');
    await request('customerReviewResponses', {
      data: {
        type: 'customerReviewResponses',
        attributes: { responseBody: reply },
        relationships: { review: { data: { type: 'customerReviews', id: reviewId } } },
      },
    });
    return { ok: true };
  }
  const [builds, versions] = await Promise.all([
    request('builds?filter[app]=' + appId + '&sort=-uploadedDate&limit=10'),
    request('apps/' + appId + '/appStoreVersions?limit=10'),
  ]);
  return {
    builds: builds.map(({ attributes: a }: { attributes: Record<string, string> }) => [
      a.version,
      a.processingState,
      a.uploadedDate,
    ]),
    versions: versions.map(({ attributes: a }: { attributes: Record<string, string> }) => [
      a.versionString,
      a.appStoreState,
      a.createdDate,
    ]),
  };
}

export async function appleReviewStatus() {
  const { token, appId } = appleSession();
  if (appId !== '6840116941') throw Error('Unexpected Apple app');
  const response = await fetch(
    'https://api.appstoreconnect.apple.com/v1/apps/' + appId +
      '/appStoreVersions?filter[platform]=IOS&filter[versionString]=1.3.0&include=build',
    { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(8500) },
  );
  if (!response.ok) throw Error('Apple lookup failed');
  const { data, included } = await response.json();
  const version = data?.[0];
  const attrs = version?.attributes;
  if (data?.length !== 1 || attrs?.versionString !== '1.3.0' || attrs.platform !== 'IOS' ||
      !attrs.appStoreState || !attrs.releaseType) throw Error('Incomplete Apple version');
  const id = version.relationships?.build?.data?.id;
  const build = included?.find((row: { id: string }) => row.id === id)?.attributes;
  if (id && (!build?.version || !build.processingState)) throw Error('Missing build data');
  return { review_state: attrs.appStoreState, release_mode: attrs.releaseType,
    build_number: build?.version ?? 'unassigned', processing: build?.processingState ?? 'NONE' };
}

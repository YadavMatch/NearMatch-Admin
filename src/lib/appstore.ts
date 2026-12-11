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

export type AppStoreReviewsPayload = {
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

  try {
    const privateKeyPem = Buffer.from(keyBase64, 'base64').toString('utf8');
    const token = buildAscJwt(issuerId, keyId, privateKeyPem);
    const res = await fetch(
      `https://api.appstoreconnect.apple.com/v1/apps/${encodeURIComponent(appId)}/customerReviews?sort=-createdDate&limit=50`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      },
    );

    if (!res.ok) {
      return {
        configured: true,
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
      appId,
      averageRating: reviews.length > 0 ? Number((sum / reviews.length).toFixed(2)) : null,
      totalReviews: reviews.length,
      distribution,
      reviews,
    };
  } catch (err) {
    return {
      configured: true,
      appId,
      averageRating: null,
      totalReviews: 0,
      distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      reviews: [],
      error: err instanceof Error ? err.message : 'Unable to reach App Store Connect API',
    };
  }
}

import { createHmac, timingSafeEqual } from 'node:crypto';
export function verifiedJob(req: Request, action: string) {
  const ts = req.headers.get('x-job-time') || '';
  const signature = req.headers.get('x-job-signature') || '';
  const secret = process.env.GROWTH_JOB_SECRET;
  if (
    !secret ||
    !/^\d{10}$/.test(ts) ||
    Math.abs(Date.now() / 1000 - Number(ts)) > 120 ||
    !/^[0-9a-f]{64}$/.test(signature)
  )
    return false;
  const mac = createHmac('sha256', secret)
    .update(action + ':' + ts)
    .digest();
  return timingSafeEqual(mac, Buffer.from(signature, 'hex'));
}

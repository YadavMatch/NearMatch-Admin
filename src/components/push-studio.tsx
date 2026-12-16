'use client';

import { BellRing, CheckCircle2, Clock, Plus, Send, Sparkles, AlertTriangle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { SpotlightCard } from '@/components/motion-primitives';
import type { PushCampaignRow, PushDeliveryRow, PushTemplateRow } from '@/lib/portal-data';

const SAMPLE_WITTY_PREVIEWS = [
  {
    vibe: 'morning',
    title: 'Good morning! Chai ya match? ☕💛',
    body: 'Your 6 daily likes just refreshed. Start the day with someone better than your alarm clock.',
  },
  {
    vibe: 'afternoon',
    title: 'Salary aayi ya sirf bills? 😂💸',
    body: 'Either way, sparking a genuine conversation on NearMatch is 100% free today 💛',
  },
  {
    vibe: 'evening',
    title: 'Chai date > texting for 3 weeks ☕💬',
    body: 'Real people, real intentions, right around your neighbourhood. Tap in now!',
  },
  {
    vibe: 'night',
    title: 'Netflix: "Are you still watching?" 📺😂',
    body: 'NearMatch: "Are you still single?" Come say hello to someone real tonight ✨',
  },
];

const CADENCE_LABELS: Record<string, string> = {
  '4x_daily': '4× Daily (09:30 · 13:30 · 18:30 · 21:30 IST)',
  '3x_daily': '3× Daily (10:00 · 16:30 · 21:00 IST)',
  '2x_daily': '2× Daily (11:00 · 20:30 IST)',
  '1x_daily': '1× Daily (19:30 IST)',
  '3x_weekly': '3× Weekly (Tue · Thu · Sun 19:30 IST)',
  one_time: 'Manual only · no scheduled sends',
};

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PushStudio({
  authorized,
  ready,
  campaigns,
  templates,
  deliveries,
}: {
  authorized: boolean;
  ready: boolean;
  campaigns: PushCampaignRow[];
  templates: PushTemplateRow[];
  deliveries: PushDeliveryRow[];
}) {
  const router = useRouter();
  const primary = campaigns[0] ?? null;

  const [cadence, setCadence] = useState<string>(primary?.cadence ?? '4x_daily');
  const [audience, setAudience] = useState<string>(primary?.audience ?? 'all');
  const [active, setActive] = useState<boolean>(primary?.active ?? true);

  const [newVibe, setNewVibe] = useState('any');
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');

  const [customTitle, setCustomTitle] = useState('');
  const [customBody, setCustomBody] = useState('');

  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const previewTitle =
    customTitle.trim() || newTitle.trim() || templates[0]?.title || SAMPLE_WITTY_PREVIEWS[0].title;
  const previewBody =
    customBody.trim() || newBody.trim() || templates[0]?.body || SAMPLE_WITTY_PREVIEWS[0].body;

  async function saveSchedule() {
    if (!primary) return;
    setBusy('schedule');
    setFeedback(null);
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_campaign',
        campaignId: primary.id,
        cadence,
        audience,
        active,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(null);
    if (!res.ok) {
      setFeedback({ ok: false, message: data.error || 'Could not update schedule.' });
      return;
    }
    if (cadence === 'one_time') setActive(false);
    setFeedback({
      ok: true,
      message: `Automation updated to ${CADENCE_LABELS[cadence] || cadence}.`,
    });
    router.refresh();
  }

  async function addTemplate(e: FormEvent) {
    e.preventDefault();
    setBusy('add');
    setFeedback(null);
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'add_template',
        slotVibe: newVibe,
        title: newTitle,
        bodyText: newBody,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(null);
    if (!res.ok) {
      setFeedback({ ok: false, message: data.error || 'Could not save template.' });
      return;
    }
    setNewTitle('');
    setNewBody('');
    setFeedback({ ok: true, message: 'Added new witty notification to the rotation bank.' });
    router.refresh();
  }

  async function toggleTemplate(templateId: string, nextActive: boolean) {
    setBusy(templateId);
    await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'toggle_template', templateId, active: nextActive }),
    });
    setBusy(null);
    router.refresh();
  }

  async function sendNow() {
    if (!primary || !!customTitle.trim() !== !!customBody.trim()) {
      setFeedback({
        ok: false,
        message:
          'Choose a campaign and provide both title and message, or leave both empty for rotation.',
      });
      return;
    }
    setBusy('send');
    const preview = await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'preview', campaignId: primary.id, audience }),
    })
      .then((r) => r.json())
      .catch(() => null);
    const count = preview?.result?.recipients;
    if (!count) {
      setBusy(null);
      setFeedback({ ok: false, message: preview?.error || 'No eligible devices.' });
      return;
    }
    if (
      !window.confirm(
        'Send to ' +
          count +
          ' eligible devices (' +
          audience +
          ') now? ' +
          (customTitle.trim() || 'Next rotating template'),
      )
    ) {
      setBusy(null);
      return;
    }
    setFeedback(null);
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'send_now',
        audience,
        campaignId: primary?.id,
        title: customTitle.trim() || undefined,
        bodyText: customBody.trim() || undefined,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      result?: { title?: string; recipients?: number; delivered?: number };
    };
    setBusy(null);
    if (!res.ok) {
      setFeedback({ ok: false, message: data.error || 'Could not dispatch push notification.' });
      return;
    }
    setFeedback({
      ok: true,
      message: `Queued "${data.result?.title ?? previewTitle}" for ${data.result?.recipients ?? 0} device(s). Check acceptance in dispatch history.`,
    });
    setCustomTitle('');
    setCustomBody('');
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Top Automation Summary & Live iPhone Lock-Screen Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SpotlightCard className="lg:col-span-7 rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-mono text-[#e88c72] uppercase tracking-wider">
                <Sparkles className="h-3.5 w-3.5" />
                Push campaigns
              </div>
              <h2 className="text-lg font-semibold text-zinc-50 mt-1">Delivery schedule · IST</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Scheduled messages rotate through active templates. Quiet hours run from 22:30 to
                09:00 IST. Manual sends use the audience selected below.
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-mono ${
                ready && authorized && active && cadence !== 'one_time'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
              }`}
            >
              {ready && !authorized ? 'PAUSED · CHECK EXPO TOKEN' : ready
                ? active && cadence !== 'one_time'
                  ? 'AUTOMATION ON'
                  : 'PAUSED'
                : 'CONNECT SERVICE KEY'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-400">Frequency</span>
              <select
                value={cadence}
                onChange={(e) => setCadence(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-[#d1674a]"
              >
                {Object.entries(CADENCE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-400">Target Audience</span>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-[#d1674a]"
              >
                <option value="all">All Opted-In Active Users</option>
                <option value="free">Free-Tier Users</option>
                <option value="premium">Premium Subscribers</option>
                <option value="inactive_3d">Inactive 3+ Days (Win-Back)</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <label className="inline-flex items-center gap-2.5 text-sm text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                disabled={cadence === 'one_time'}
                checked={cadence !== 'one_time' && active}
                onChange={(e) => setActive(e.target.checked)}
                className="accent-[#d1674a] h-4 w-4"
              />
              Enable automatic scheduled rotation
            </label>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={busy !== null || !primary}
                onClick={saveSchedule}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-zinc-100 hover:bg-zinc-800 disabled:opacity-50"
              >
                <Clock className="h-3.5 w-3.5 text-[#d1674a]" />
                {busy === 'schedule' ? 'Saving…' : 'Save Schedule'}
              </button>

              <button
                type="button"
                disabled={!ready || !authorized || busy !== null}
                onClick={sendNow}
                className="inline-flex items-center gap-2 rounded-xl bg-[#d1674a] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#dc7458] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {busy === 'send' ? 'Sending…' : 'Send Witty Push Now'}
              </button>
            </div>
          </div>

          {feedback ? (
            <div
              className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
                feedback.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-red-500/30 bg-red-500/10 text-red-200'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
              )}
              <span>{feedback.message}</span>
            </div>
          ) : null}
        </SpotlightCard>

        {/* Live iPhone Lock-Screen Notification Preview */}
        <SpotlightCard className="lg:col-span-5 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              iPhone Lock-Screen Preview
            </span>
            <BellRing className="h-4 w-4 text-[#d1674a]" />
          </div>

          <div className="rounded-3xl border border-zinc-800 bg-gradient-to-b from-[#1f1410] via-[#121015] to-[#0a0b0e] p-5 space-y-5">
            <div className="text-center space-y-0.5 pt-1">
              <p className="text-[11px] font-medium text-zinc-400">Friday, 11 December</p>
              <p className="text-4xl font-semibold tracking-tight text-white tabular-nums">18:30</p>
            </div>

            {/* iOS Glass Notification Banner */}
            <div className="rounded-2xl border border-white/15 bg-white/10 backdrop-blur-xl p-3.5 shadow-xl flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#d1674a] to-[#8f3924] flex items-center justify-center font-mono text-xs font-bold text-white shrink-0 shadow">
                NM
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">{previewTitle}</span>
                  <span className="text-[10px] text-zinc-300 shrink-0">now</span>
                </div>
                <p className="text-xs text-zinc-200 leading-snug">{previewBody}</p>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Optional: type instant custom title + emoji…"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950/90 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-[#d1674a]"
              />
              <input
                value={customBody}
                onChange={(e) => setCustomBody(e.target.value)}
                placeholder="Optional: custom message for 1-click Send Now…"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950/90 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-[#d1674a]"
              />
            </div>
          </div>
        </SpotlightCard>
      </div>

      {/* Add New Witty Template + 24-Line Rotating Bank */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={addTemplate}
          className="lg:col-span-4 eng-card rounded-2xl p-6 space-y-4 h-fit"
        >
          <h3 className="text-sm font-semibold text-zinc-100">Add Witty Joke to Rotation</h3>
          <label className="block space-y-1.5">
            <span className="text-xs text-zinc-400">Time Slot Vibe</span>
            <select
              value={newVibe}
              onChange={(e) => setNewVibe(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-[#d1674a]"
            >
              <option value="morning">Morning (09:30 IST)</option>
              <option value="afternoon">Afternoon (13:30 IST)</option>
              <option value="evening">Evening (18:30 IST)</option>
              <option value="night">Night (21:30 IST)</option>
              <option value="weekend">Weekend Special</option>
              <option value="any">Any Slot</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-zinc-400">Title (with emoji)</span>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Chai break pe akela? ☕😉"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-[#d1674a]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-zinc-400">Witty Body</span>
            <textarea
              rows={3}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="Write a playful 1–2 line nudge…"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-[#d1674a]"
            />
          </label>
          <button
            type="submit"
            disabled={busy === 'add'}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-800 border border-zinc-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5 text-[#d1674a]" />
            Add to Auto-Rotation
          </button>
        </form>

        <div className="lg:col-span-8 eng-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Rotating Witty Template Bank ({templates.length || SAMPLE_WITTY_PREVIEWS.length}{' '}
                loaded)
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                {templates.length > 0
                  ? 'Live rows from Supabase public.push_templates'
                  : 'Showing starter preview — add SUPABASE_SERVICE_ROLE_KEY in .env.local to edit all 24 live templates'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {(templates.length > 0
              ? templates
              : SAMPLE_WITTY_PREVIEWS.map((s, idx) => ({
                  id: `sample-${idx}`,
                  slotVibe: s.vibe,
                  title: s.title,
                  body: s.body,
                  active: true,
                  timesSent: 0,
                }))
            ).map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-xl border border-zinc-800/80 bg-zinc-950/65 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-zinc-900 border border-zinc-800 px-2 py-0.5 text-[10px] font-mono uppercase text-[#e88c72]">
                    {tpl.slotVibe}
                  </span>
                  {templates.length > 0 ? (
                    <button
                      type="button"
                      disabled={busy === tpl.id}
                      onClick={() => toggleTemplate(tpl.id, !tpl.active)}
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                        tpl.active
                          ? 'border-emerald-500/35 text-emerald-300 bg-emerald-500/10'
                          : 'border-zinc-700 text-zinc-500 bg-zinc-900'
                      }`}
                    >
                      {tpl.active ? 'ON' : 'OFF'}
                    </button>
                  ) : null}
                </div>
                <p className="text-xs font-semibold text-zinc-100">{tpl.title}</p>
                <p className="text-[11px] text-zinc-400 leading-relaxed">{tpl.body}</p>
              </div>
            ))}
          </div>

          {deliveries.length > 0 ? (
            <div className="pt-4 border-t border-zinc-800/80 space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-zinc-500">
                Recent dispatches · Expo acceptance does not confirm device delivery
              </p>
              <div className="space-y-2">
                {deliveries.slice(0, 5).map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/70 bg-zinc-950/50 px-3 py-2 text-xs"
                  >
                    <span className="text-zinc-200 truncate">{d.title}</span>
                    <span className="font-mono text-[11px] text-zinc-400 shrink-0 tabular-nums">
                      {d.recipientsCount > d.deliveredCount + d.failedCount
                        ? d.recipientsCount + ' queued'
                        : d.deliveredCount + '/' + d.recipientsCount + ' accepted'}{' '}
                      · {formatDateTime(d.dispatchedAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

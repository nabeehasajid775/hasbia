"use client";

import { useState } from "react";
import { Modal } from "@/components/room/Modal";
import { Spinner, inputClass } from "@/components/ui/form";
import { LETTER_PAPERS } from "@/lib/items/schemas";
import { toLocalInput } from "@/lib/plans/events";
import { isOpen, untilText, type MemItem, type Teaser } from "@/lib/memories/model";
import { EmptyState, Who, fmtWhen, nameOf, type Ctx } from "./shared";

type Letter = Extract<MemItem, { kind: "letter" }>;
export type LetterDraft = { title: string; body: string; paper: string; audience: string[] | null; seal: boolean; unlock_at: string; occasion?: string };

export function newLetterDraft(preset?: Partial<LetterDraft>): LetterDraft {
  const t = new Date();
  t.setDate(t.getDate() + 1);
  t.setHours(9, 0, 0, 0);
  return { title: "", body: "", paper: LETTER_PAPERS[0], audience: null, seal: false, unlock_at: t.toISOString(), ...preset };
}

export function Letters({
  ctx,
  letters,
  teasers,
  onWrite,
  onOpen,
}: {
  ctx: Ctx;
  letters: Letter[];
  teasers: Teaser[];
  onWrite: () => void;
  onOpen: (id: string) => void;
}) {
  const waiting = teasers.filter((t) => t.kind === "letter").sort((a, b) => a.unlock_at.localeCompare(b.unlock_at));
  const forMe = letters.filter((l) => l.author_id !== ctx.me && isOpen(l, ctx.now)).sort((a, b) => (b.unlock_at ?? b.created_at).localeCompare(a.unlock_at ?? a.created_at));
  const sent = letters.filter((l) => l.author_id === ctx.me).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const toText = (l: Letter) => (l.audience?.length ? l.audience.map((id) => nameOf(ctx, id)).join(", ") : "everyone");

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-6">
        <div className="paper-card flex flex-wrap items-center gap-4 p-6">
          <span className="text-5xl">💌</span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-semibold">Write a letter</h2>
            <p className="text-ink-soft">To everyone or someone special. Send it now, or seal it so it opens on a day you pick.</p>
          </div>
          <button onClick={onWrite} className="btn btn-primary px-5 py-3">
            ✍️ Start writing
          </button>
        </div>

        {waiting.length > 0 && (
          <section>
            <h3 className="font-display text-lg font-semibold">Waiting to be opened</h3>
            <ul className="mt-2 space-y-2" data-testid="sealed-letters">
              {waiting.map((t) => (
                <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-white/80 px-4 py-3 shadow-paper">
                  <span className="text-3xl">🔒</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">A sealed letter from {nameOf(ctx, t.author_id)}</span>
                    <span className="block text-xs text-ink-soft">Opens {fmtWhen(t.unlock_at)}</span>
                  </span>
                  <span className="rounded-full bg-paper px-3 py-1 text-xs font-bold tabular-nums text-ink-soft">in {untilText(t.unlock_at, ctx.now)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="font-display text-lg font-semibold">For you</h3>
          {forMe.length ? (
            <ul className="mt-2 grid gap-3 sm:grid-cols-2" data-testid="letters-for-me">
              {forMe.map((l) => (
                <li key={l.id}>
                  <button onClick={() => onOpen(l.id)} className="block w-full rounded-2xl p-4 text-left shadow-paper transition hover:-translate-y-0.5 hover:shadow-lift" style={{ background: l.data.paper }}>
                    <span className="flex items-center gap-2 text-xs text-ink-soft">
                      <Who ctx={ctx} id={l.author_id} size={20} /> from {nameOf(ctx, l.author_id)}
                      {l.unlock_at && " · was sealed"}
                    </span>
                    <span className="font-display mt-2 block text-lg font-semibold">{l.data.title || "A letter"}</span>
                    <span className="mt-1 line-clamp-2 block text-sm text-ink-soft">{l.data.body}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState emoji="📭" title="No letters yet" body="When someone in this Space writes to you, it lands here. Sealed ones show up above with a countdown." />
          )}
        </section>
      </div>

      <section className="h-fit rounded-[24px] bg-white/70 p-5">
        <h3 className="font-display text-lg font-semibold">You wrote</h3>
        <ul className="mt-2 space-y-2" data-testid="letters-sent">
          {sent.map((l) => {
            const sealed = !isOpen(l, ctx.now);
            return (
              <li key={l.id}>
                <button onClick={() => onOpen(l.id)} className="flex w-full items-center gap-3 rounded-2xl bg-white px-3 py-2.5 text-left shadow-paper hover:bg-paper">
                  <span className="text-2xl">{sealed ? "🔒" : "✉️"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{l.data.title || l.data.body.slice(0, 40)}</span>
                    <span className="block text-xs text-ink-soft">
                      to {toText(l)} · {sealed ? `opens in ${untilText(l.unlock_at!, ctx.now)}` : "delivered"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          {!sent.length && <li className="text-sm text-ink-faint">Nothing yet.</li>}
        </ul>
      </section>
    </div>
  );
}

export function LetterComposer({
  ctx,
  initial,
  onClose,
  onSend,
}: {
  ctx: Ctx;
  initial: LetterDraft;
  onClose: () => void;
  onSend: (d: LetterDraft) => Promise<void>;
}) {
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const others = [...ctx.members.values()].filter((m) => m.user_id !== ctx.me);
  const set = (p: Partial<LetterDraft>) => setD((x) => ({ ...x, ...p }));
  const toggleTo = (id: string) => {
    const cur = d.audience ?? [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    set({ audience: next.length ? next : null });
  };

  return (
    <Modal title={d.occasion ? `A letter for ${d.occasion}` : "Write a letter"} onClose={onClose} wide>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          if (!d.body.trim()) return setErr("Your letter is empty.");
          if (d.seal && new Date(d.unlock_at).getTime() <= Date.now() + 30_000) return setErr("Pick an opening time in the future.");
          setBusy(true);
          try {
            await onSend(d);
            onClose();
          } catch (x) {
            setErr(x instanceof Error ? x.message : "Couldn't send it.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {others.length > 0 ? (
          <div>
            <span className="mb-1.5 block text-sm font-bold">To</span>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => set({ audience: null })} aria-pressed={!d.audience} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${!d.audience ? "bg-ink text-white" : "bg-paper text-ink-soft"}`}>
                Everyone
              </button>
              {others.map((m) => {
                const on = d.audience?.includes(m.user_id) ?? false;
                return (
                  <button key={m.user_id} type="button" onClick={() => toggleTo(m.user_id)} aria-pressed={on} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${on ? "bg-rose text-white" : "bg-paper text-ink-soft"}`}>
                    {m.name}
                  </button>
                );
              })}
            </div>
            {d.audience && <p className="mt-1 text-xs text-ink-faint">Only you and {d.audience.map((id) => nameOf(ctx, id)).join(", ")} can ever read this one.</p>}
          </div>
        ) : (
          <p className="rounded-2xl bg-paper px-4 py-2.5 text-sm text-ink-soft">You&apos;re the only one here so far. Seal it, and whoever joins will see it when it opens.</p>
        )}
        <input value={d.title} onChange={(e) => set({ title: e.target.value.slice(0, 80) })} className={inputClass} placeholder="Title (optional)" aria-label="Letter title" />
        <textarea
          value={d.body}
          onChange={(e) => set({ body: e.target.value.slice(0, 5000) })}
          rows={9}
          className="font-display w-full resize-y rounded-2xl px-5 py-4 text-lg leading-8 shadow-paper outline-none focus:shadow-[inset_0_0_0_2px_var(--color-rose)]"
          style={{ background: d.paper, backgroundImage: "repeating-linear-gradient(transparent 0 31px, rgba(43,32,26,0.07) 31px 32px)" }}
          placeholder="Dear…"
          aria-label="Your letter"
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold">Paper</span>
          {LETTER_PAPERS.map((p) => (
            <button key={p} type="button" onClick={() => set({ paper: p })} aria-label={`Paper ${p}`} aria-pressed={d.paper === p} className={`h-7 w-7 rounded-full border border-ink/10 ${d.paper === p ? "ring-2 ring-ink ring-offset-2" : ""}`} style={{ background: p }} />
          ))}
          <span className="ml-auto text-xs text-ink-faint">{d.body.length}/5000</span>
        </div>
        <div className="rounded-2xl bg-paper p-4">
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" checked={d.seal} onChange={(e) => set({ seal: e.target.checked })} className="h-4 w-4 accent-[var(--color-rose)]" /> 🔒 Seal it until a date
          </label>
          {d.seal && (
            <div className="mt-3">
              <input
                type="datetime-local"
                value={toLocalInput(new Date(d.unlock_at))}
                onChange={(e) => e.target.value && set({ unlock_at: new Date(e.target.value).toISOString() })}
                className={inputClass}
                aria-label="Opens on"
              />
              <p className="mt-1.5 text-xs text-ink-soft">Nobody else can read it, or even see what it says, until then. They&apos;ll see that a sealed letter from you is waiting.</p>
            </div>
          )}
        </div>
        {err && <p role="alert" className="rounded-2xl bg-rose-soft/70 px-4 py-2.5 text-sm font-semibold text-rose-deep">{err}</p>}
        <button className="btn btn-primary w-full py-3" disabled={busy}>
          {busy && <Spinner />} {d.seal ? "Seal and send" : "Send letter"}
        </button>
      </form>
    </Modal>
  );
}

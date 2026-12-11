import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";

// Only sections that work end to end are listed. Each module adds its card when it ships.
const PILLARS = [
  {
    title: "Photobooth",
    body: "Countdowns, filters, frames and stickers. No account needed.",
    emoji: "📸",
    tint: "bg-rose-soft",
    cta: "Open the booth",
    href: "/booth",
  },
  {
    title: "Spaces",
    body: "A private Space for each of your circles: a duo, or a group of up to 12.",
    emoji: "🏡",
    tint: "bg-butter/60",
    cta: "Make a Space",
    href: "/spaces",
  },
  {
    title: "Your room",
    body: "A shared wall for notes, photos, doodles and stickers. React, comment and pin memories, live.",
    emoji: "🧷",
    tint: "bg-sage/45",
    cta: "Open your Spaces",
    href: "/spaces",
  },
  {
    title: "Memories",
    body: "A timeline of your story, letters sealed until a date, and time capsules you fill together.",
    emoji: "💌",
    tint: "bg-apricot/40",
    cta: "Get started",
    href: "/signup",
  },
  {
    title: "Playground",
    body: "Ten live games to play together: Draw & Guess, quizzes, Would You Rather, Creature Lab and more.",
    emoji: "🎲",
    tint: "bg-sage/45",
    cta: "Get started",
    href: "/signup",
  },
  {
    title: "Plans",
    body: "A shared calendar with countdowns, birthdays that repeat, a bucket list and a date-idea picker.",
    emoji: "🗓️",
    tint: "bg-lilac/45",
    cta: "Get started",
    href: "/signup",
  },
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1 overflow-x-hidden">
        {/* Hero */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:pt-14">
          <div className="animate-rise">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-rose-deep shadow-paper">
              <span className="h-2 w-2 rounded-full bg-rose" /> For couples, friends, siblings and small groups
            </p>
            <h1 className="font-display text-5xl font-semibold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
              A little room <br className="hidden sm:block" />
              for <em className="text-rose not-italic">your people.</em>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-soft">
              A private little world for your partner, your best friend, your siblings or the whole group. Make a
              Space, send the invite link, and start making memories together.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/spaces" className="btn btn-primary px-7 py-4 text-lg">
                Make your Space
              </Link>
              <Link href="/booth" className="btn btn-ghost px-6 py-4">
                Try the photobooth
              </Link>
            </div>
            <p className="mt-4 text-sm text-ink-faint">The solo booth needs no sign-up; its photos stay on your device.</p>
          </div>

          <HeroStrips />
        </section>

        {/* Pillars */}
        <section className="mx-auto w-full max-w-6xl px-5 pb-24 sm:px-8">
          <h2 className="font-display text-3xl font-semibold sm:text-4xl">What lives in a Hasbia space</h2>
          <p className="mt-2 max-w-xl text-ink-soft">
            Everything you make together lands in one place you all come back to.
          </p>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PILLARS.map((p, i) => {
              const card = (
                <div
                  className="paper-card relative h-full p-5 transition hover:-translate-y-1 hover:shadow-lift"
                  style={{ rotate: `${[-1.2, 0.8, -0.6, 1, -0.9][i]}deg` }}
                >
                  <span className={`mb-4 grid h-12 w-12 place-items-center rounded-2xl text-2xl ${p.tint}`}>{p.emoji}</span>
                  <h3 className="font-display text-xl font-semibold">{p.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{p.body}</p>
                  <span className="mt-4 inline-block text-sm font-bold text-rose-deep">{p.cta} →</span>
                </div>
              );
              return (
                <Link key={p.title} href={p.href} className="block">
                  {card}
                </Link>
              );
            })}
          </div>
        </section>
      </main>
      <footer className="border-t border-ink/5 py-8 text-center text-sm text-ink-faint">
        made with <span className="text-rose">♥</span> in hasbia
      </footer>
    </>
  );
}

function HeroStrips() {
  const strips = [
    { bg: "linear-gradient(#ffd3dc,#f7a1b4)", faces: ["🥰", "😜", "🤭", "😘"], rot: -9, x: "4%", caption: "us ♡" },
    { bg: "#fff7ee", faces: ["😎", "🤪", "😂", "🫶"], rot: 4, x: "34%", caption: "besties" },
    { bg: "linear-gradient(#1f2340,#3a2b5c)", faces: ["🌙", "😴", "✨", "💫"], rot: 13, x: "62%", caption: "date night", dark: true },
  ];
  const photoTints = ["#ffb37a", "#c6b3f0", "#9bc9a5", "#ffe08a"];
  return (
    <div className="relative mx-auto h-[440px] w-full max-w-[460px] sm:h-[520px]" aria-hidden="true">
      {strips.map((s, i) => (
        <div
          key={i}
          className="animate-rise absolute top-6 w-[38%] rounded-[4px] p-[5%] pb-0 shadow-lift"
          style={{ left: s.x, rotate: `${s.rot}deg`, background: s.bg, animationDelay: `${i * 120}ms` }}
        >
          {s.faces.map((f, j) => (
            <div
              key={j}
              className="mb-[7%] grid aspect-[4/3] place-items-center rounded-[6px] text-3xl sm:text-4xl"
              style={{ background: `linear-gradient(135deg, ${photoTints[(i + j) % 4]}, #fff7ee)` }}
            >
              {f}
            </div>
          ))}
          <p
            className={`font-display pb-4 pt-1 text-center text-sm font-semibold sm:text-base ${
              s.dark ? "text-[#fdf3e1]" : "text-ink"
            }`}
          >
            {s.caption}
          </p>
        </div>
      ))}
      <span className="absolute bottom-6 left-[8%] rotate-[-8deg] rounded-full bg-butter px-4 py-2 font-display text-lg font-semibold shadow-paper">
        3… 2… 1…
      </span>
      <span className="absolute right-[4%] top-0 text-4xl">✨</span>
    </div>
  );
}

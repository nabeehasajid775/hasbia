/* eslint-disable @next/next/no-img-element -- signed Supabase URLs, no need for next/image here */
type Person = { display_name: string; color: string; avatar_url: string | null };

export function Avatar({ person, size = 36, ring = true }: { person: Person; size?: number; ring?: boolean }) {
  const initial = (person.display_name || "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      title={person.display_name}
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-display font-semibold text-white ${
        ring ? "ring-[3px] ring-white" : ""
      }`}
      style={{ width: size, height: size, background: person.color, fontSize: size * 0.44 }}
    >
      {person.avatar_url ? <img src={person.avatar_url} alt="" className="h-full w-full object-cover" /> : initial}
    </span>
  );
}

export function AvatarStack({ people, size = 32, max = 5 }: { people: Person[]; size?: number; max?: number }) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <span className="flex items-center">
      {shown.map((p, i) => (
        <span key={i} style={{ marginLeft: i ? -size * 0.3 : 0 }}>
          <Avatar person={p} size={size} />
        </span>
      ))}
      {extra > 0 && (
        <span
          className="grid place-items-center rounded-full bg-paper-deep text-xs font-bold text-ink-soft ring-[3px] ring-white"
          style={{ width: size, height: size, marginLeft: -size * 0.3 }}
        >
          +{extra}
        </span>
      )}
    </span>
  );
}

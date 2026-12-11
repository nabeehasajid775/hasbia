import Link from "next/link";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`group inline-flex items-center gap-2 ${className}`} aria-label="Hasbia home">
      <span className="relative grid h-9 w-9 place-items-center rounded-[12px] bg-rose text-white shadow-[0_3px_0_var(--color-rose-deep)] transition-transform group-hover:-rotate-6">
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 20.5c-.3 0-.6-.1-.8-.3C6.6 16.4 3.5 13.6 3.5 9.9 3.5 7.4 5.4 5.5 7.8 5.5c1.6 0 3.1.8 4.2 2.1 1.1-1.3 2.6-2.1 4.2-2.1 2.4 0 4.3 1.9 4.3 4.4 0 3.7-3.1 6.5-7.7 10.3-.2.2-.5.3-.8.3Z"
          />
        </svg>
      </span>
      <span className="font-display text-[1.6rem] font-semibold leading-none tracking-tight text-ink">hasbia</span>
    </Link>
  );
}

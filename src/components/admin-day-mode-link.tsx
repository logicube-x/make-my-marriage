import Link from 'next/link';

export function AdminDayModeLink() {
  return (
    <Link
      href="/day"
      className="flex items-center gap-2 rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5 shrink-0 fill-none stroke-current"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      Wedding Day Mode
    </Link>
  );
}

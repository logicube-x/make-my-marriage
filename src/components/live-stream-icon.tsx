export function LiveStreamIcon({ className = 'size-5 shrink-0' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`${className} fill-none stroke-current`}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="2.5" y="7" width="19" height="13" rx="2" />
      <path d="m8 3 4 4 4-4" />
      <polygon points="10,11 10,16 15,13.5" className="fill-current stroke-none" />
    </svg>
  );
}

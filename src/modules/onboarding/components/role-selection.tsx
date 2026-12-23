import type { PlanningRole } from '@/modules/onboarding/onboarding.types';
const roles = [
  { value: 'BRIDE', title: "I'm the bride", description: "I'm planning my own wedding." },
  { value: 'GROOM', title: "I'm the groom", description: "I'm planning my own wedding." },
  {
    value: 'RELATIVE',
    title: "I'm a family member",
    description: "I'm helping someone in my family plan their wedding.",
  },
] as const;

function RoleIcon({ role }: { role: PlanningRole }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 sm:size-6 lg:size-[22px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      {role === 'BRIDE' && (
        <>
          <path
            className="lg:hidden"
            d="M12 20.5 4.3 13C-1 7.5 6.1.4 12 6.3 17.9.4 25 7.5 19.7 13Z"
          />
          <path
            className="hidden lg:block"
            d="M12 21C6 21 2 16 2 9c6 1 10 5 10 12Zm0 0c6 0 10-5 10-12-6 1-10 5-10 12ZM7 11c.6-3 2.6-6 5-8 2.4 2 4.4 5 5 8"
          />
        </>
      )}
      {role === 'GROOM' && (
        <>
          <circle cx="12" cy="8" r="3.2" />
          <path d="M5 20v-2c0-5 14-5 14 0v2Z" />
        </>
      )}
      {role === 'RELATIVE' && (
        <>
          <g className="lg:hidden">
            <circle cx="12" cy="8.5" r="2.25" />
            <path d="M6.5 18v-1c0-4 11-4 11 0v1Z" />
            <path
              fill="currentColor"
              stroke="none"
              d="M6 11a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm16 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM0 18v-1q0-3 6-3-2 1-2 4Zm24 0v-1q0-3-6-3 2 1 2 4Z"
            />
          </g>
          <g className="hidden lg:block">
            <circle cx="9" cy="8" r="3" />
            <path d="M2 19v-1c0-5 14-5 14 0v1ZM14 5a3 3 0 0 1 0 6m3 3c3 .4 5 2 5 4v1h-4" />
          </g>
        </>
      )}
    </svg>
  );
}

export function RoleSelection({
  selected,
  onSelect,
  onContinue,
}: {
  selected: PlanningRole | null;
  onSelect: (role: PlanningRole) => void;
  onContinue: () => void;
}) {
  return (
    <div className="flex flex-col max-sm:flex-1">
      <fieldset className="flex min-w-0 flex-col gap-3.5 sm:max-lg:gap-4">
        <legend className="sr-only">Planning role</legend>
        {roles.map(({ value, title, description }) => (
          <label
            key={value}
            className="group flex cursor-pointer items-center gap-3.5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-5 hover:border-primary-container/50 has-checked:border-primary-container has-checked:bg-primary-fixed/35 has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-primary-container motion-safe:transition-colors max-[360px]:gap-2 max-[360px]:p-3 sm:gap-4 sm:max-lg:border-outline-variant sm:max-lg:has-checked:bg-primary-fixed/30 sm:max-lg:has-checked:inset-ring sm:max-lg:has-checked:inset-ring-primary-container lg:gap-5 lg:rounded-2xl lg:border-outline-variant/50 lg:p-6 lg:has-checked:bg-primary-fixed/25"
          >
            <input
              type="radio"
              name="creator"
              value={value}
              className="sr-only"
              checked={selected === value}
              onChange={() => onSelect(value)}
            />
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-outline-variant/30 bg-surface-container-low text-on-surface-variant group-has-checked:border-outline-variant/40 group-has-checked:bg-surface-container-lowest group-has-checked:text-primary-container max-sm:self-start sm:size-11 lg:rounded-xl">
              <RoleIcon role={value} />
            </span>
            <span className="flex-1">
              <span className="mb-0.5 block text-label-lg sm:text-title-md sm:max-lg:mb-0 sm:max-lg:group-has-checked:text-primary">
                {title}
              </span>
              <span className="block text-body-sm text-on-surface-variant sm:text-body-md">
                {description}
              </span>
            </span>
            <span
              aria-hidden="true"
              className="grid size-6 shrink-0 place-items-center rounded-full border border-outline-variant text-on-primary group-has-checked:border-primary-container group-has-checked:bg-primary-container"
            >
              {selected === value && (
                <svg
                  viewBox="0 0 16 16"
                  className="size-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <path d="m2.5 8 3.5 3.5 7.5-7.5" />
                </svg>
              )}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="mt-auto pt-6 sm:pt-8">
        <button
          type="button"
          disabled={!selected}
          onClick={onContinue}
          className="flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary-container text-label-lg text-on-primary enabled:hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-container disabled:cursor-not-allowed disabled:bg-[#e3e2df] disabled:text-on-surface-variant motion-safe:transition-colors"
        >
          Continue <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}

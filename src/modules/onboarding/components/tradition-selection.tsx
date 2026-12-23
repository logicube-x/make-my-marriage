import type { Tradition } from '@/modules/onboarding/onboarding.types';
import { StepActions } from '@/modules/onboarding/components/step-actions';

const traditions = [
  {
    name: 'Hindu',
    functions: 'Haldi, Mehendi, Sangeet, Baraat, Wedding & Reception',
    icon: (
      <path d="M3 21v-6h18v6H3Zm3-6 2-4h8l2 4M9 11l1-4h4l1 4m-3-4V2l4 1-4 1m-2 17v-3h4v3M3 12v3m18-3v3" />
    ),
  },
  {
    name: 'Muslim',
    functions: 'Mangni, Mehendi, Nikah, Rukhsat & Walima',
    icon: (
      <path d="M2 21V10h3v11M19 21V10h3v11H2M5 14h14M8 14c-4-6 2-6 4-10 2 4 8 4 4 10M10 21v-2a2 2 0 0 1 4 0v2M3.5 7V5m17 2V5" />
    ),
  },
  {
    name: 'Christian',
    functions: 'Engagement, Bridal Shower, Rehearsal, Ceremony & Reception',
    icon: (
      <path d="M12 2v6M9 4h6m-9 17v-9l6-4 6 4v9H6Zm4 0v-4a2 2 0 0 1 4 0v4m-8-7-4 2v5h20v-5l-4-2" />
    ),
  },
  {
    name: 'Sikh',
    functions: 'Roka, Mehendi, Maiyan, Anand Karaj & Reception',
    icon: (
      <>
        <path d="m12 1 3 3h5v5l3 3-3 3v5h-5l-3 3-3-3H4v-5l-3-3 3-3V4h5Z" />
        <circle cx="12" cy="12" r="5" />
      </>
    ),
  },
  {
    name: 'Jain',
    functions: 'Lagna Lekhan, Mehendi, Sangeet, Vidhi & Reception',
    icon: (
      <path d="M12 21C6 21 2 16 2 9c6 1 10 5 10 12Zm0 0c6 0 10-5 10-12-6 1-10 5-10 12ZM7 11c.6-3 2.6-6 5-8 2.4 2 4.4 5 5 8" />
    ),
  },
] as const;

export function TraditionSelection({
  selected,
  onSelect,
  onBack,
  onFinish,
}: {
  selected: Tradition | null;
  onSelect: (choice: Tradition) => void;
  onBack: () => void;
  onFinish: (choice: Tradition | null) => void;
}) {
  return (
    <form
      className="flex flex-col max-sm:flex-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (selected) onFinish(selected);
      }}
    >
      <fieldset className="flex min-w-0 flex-col gap-3 sm:gap-3.5">
        <legend className="sr-only">Wedding tradition</legend>
        {traditions.map(({ name, functions, icon }) => (
          <label
            key={name}
            className="group grid cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-x-3.5 gap-y-0.5 rounded-xl border border-outline-variant bg-white p-4 hover:border-primary-container/50 has-checked:border-primary-container has-checked:bg-primary-fixed/30 has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-primary-container motion-safe:transition-colors max-[360px]:gap-x-2 max-[360px]:p-3 sm:gap-x-4 sm:p-5 sm:has-checked:bg-primary-fixed/35 lg:has-checked:bg-primary-fixed/40 lg:has-checked:inset-ring lg:has-checked:inset-ring-primary-container"
          >
            <input
              type="radio"
              name="tradition"
              value={name}
              checked={selected === name}
              onChange={() => onSelect(name)}
              className="sr-only"
            />
            <span className="row-span-2 grid size-10 place-items-center rounded-lg border border-outline-variant/60 bg-surface-container-low text-on-surface-variant group-has-checked:bg-white group-has-checked:text-primary-container max-lg:mt-0.5 max-lg:self-start lg:size-11">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-5 sm:size-[22px]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                {icon}
              </svg>
            </span>
            <span className="text-label-lg text-primary sm:max-lg:text-title-md sm:max-lg:text-on-surface">
              {name} Wedding
            </span>
            <span
              aria-hidden="true"
              className="col-start-3 row-start-1 grid size-5 place-items-center rounded-full border border-outline-variant bg-white text-white group-has-checked:border-primary-container group-has-checked:bg-primary-container sm:row-span-2 sm:max-lg:mt-1 sm:max-lg:self-start lg:size-6"
            >
              {selected === name && (
                <svg
                  viewBox="0 0 16 16"
                  className="size-4 fill-none stroke-current"
                  strokeWidth="1.6"
                >
                  <path d="m2.5 8 3.5 3.5 7.5-7.5" />
                </svg>
              )}
            </span>
            <span className="col-start-2 row-start-2 text-body-sm leading-snug text-on-surface-variant max-sm:col-end-4 sm:text-body-md">
              Includes {functions}.
            </span>
          </label>
        ))}
      </fieldset>
      <StepActions finalStep disabled={!selected} onBack={onBack} onSkip={() => onFinish(null)} />
    </form>
  );
}

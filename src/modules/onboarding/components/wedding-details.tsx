import { useRef, useState, type FormEvent } from 'react';
import { StepActions } from '@/modules/onboarding/components/step-actions';
import { validWeddingDate } from '@/modules/onboarding/onboarding.schema';
import { zones, type Details } from '@/modules/onboarding/onboarding.types';

const inputClass =
  'h-13 w-full min-w-0 rounded-xl border border-outline-variant bg-white px-4 text-body-lg text-on-surface placeholder:text-outline focus:border-primary-container focus:ring-1 focus:ring-primary-container focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:text-outline aria-invalid:border-error aria-invalid:ring-error sm:text-body-md';

export function WeddingDetails({
  details,
  savedDetails,
  onChange,
  onBack,
  onSubmit,
  onSkip,
  dateOnly = false,
}: {
  details: Details;
  savedDetails: Details | undefined;
  onChange: (value: Details) => void;
  onBack: () => void;
  onSubmit: () => void;
  onSkip?: () => void;
  dateOnly?: boolean;
}) {
  const [dateError, setDateError] = useState(false);
  const dateInput = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      (!details.undecided && dateInput.current?.validity.badInput) ||
      !validWeddingDate(details, savedDetails)
    ) {
      setDateError(true);
      dateInput.current?.focus();
      return;
    }
    onSubmit();
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col max-sm:flex-1">
      <div className="flex flex-col gap-5 sm:max-lg:gap-6">
        {!dateOnly && (
          <div className="grid gap-5 md:max-lg:grid-cols-2">
            {(['bride', 'groom'] as const).map((name) => (
              <div key={name}>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor={name + '-name'} className="text-label-lg">
                    {name === 'bride' ? 'Bride’s name' : 'Groom’s name'}
                  </label>
                  <span className="hidden text-label-md text-outline lg:block">Optional</span>
                </div>
                <input
                  id={name + '-name'}
                  maxLength={100}
                  className={inputClass}
                  placeholder={name === 'bride' ? 'e.g. Riya Sharma' : 'e.g. Kabir Mehta'}
                  value={details[name]}
                  onChange={(event) => onChange({ ...details, [name]: event.target.value })}
                />
              </div>
            ))}
          </div>
        )}
        <div>
          <label className="mb-1.5 block text-label-lg" htmlFor="wedding-date">
            Wedding date
          </label>
          <div className="relative">
            <input
              id="wedding-date"
              type="date"
              ref={dateInput}
              className={`${inputClass} peer relative appearance-none pr-11 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 ${details.date && !details.undecided ? '' : 'lg:not-focus:text-transparent'}`}
              value={details.undecided ? '' : details.date}
              disabled={details.undecided}
              aria-invalid={dateError}
              aria-describedby={dateError ? 'date-error' : undefined}
              onChange={(event) => {
                setDateError(false);
                onChange({ ...details, date: event.target.value });
              }}
            />
            {(!details.date || details.undecided) && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-4 hidden items-center text-body-md text-outline peer-focus:hidden lg:flex"
              >
                Select a date
              </span>
            )}
            <span
              aria-hidden="true"
              className="symbol pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[20px] text-on-surface-variant"
            >
              calendar_today
            </span>
          </div>
          {dateError && (
            <p role="alert" id="date-error" className="mt-2 text-body-sm text-error">
              Please select a future wedding date, or choose “Date not decided yet”.
            </p>
          )}
          <label className="mt-3 inline-flex cursor-pointer items-center gap-2.5 text-body-md text-on-surface-variant">
            <input
              id="date-undecided"
              type="checkbox"
              checked={details.undecided}
              onChange={(event) => {
                setDateError(false);
                onChange({ ...details, undecided: event.target.checked });
              }}
              className="size-5 cursor-pointer accent-primary-container sm:size-4"
            />
            Date not decided yet
          </label>
        </div>
        {!dateOnly && (
          <div>
            <label className="mb-1.5 block text-label-lg" htmlFor="wedding-timezone">
              Wedding time zone
            </label>
            <div className="relative">
              <select
                id="wedding-timezone"
                className={`${inputClass} cursor-pointer appearance-none bg-none py-0 pr-10 leading-[3.125rem] truncate`}
                style={{ WebkitAppearance: 'none', MozAppearance: 'none', appearance: 'none' }}
                value={details.timeZone}
                onChange={(event) => {
                  setDateError(false);
                  const zone = zones.find(([id]) => id === event.target.value);
                  if (zone) onChange({ ...details, timeZone: zone[0] });
                }}
              >
                {zones.map(([zone, label]) => (
                  <option key={zone} value={zone}>
                    {zone} ({label})
                  </option>
                ))}
              </select>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 fill-none stroke-on-surface-variant stroke-2"
              >
                <path d="m5 8 5 5 5-5" />
              </svg>
            </div>
          </div>
        )}
      </div>
      {onSkip ? (
        <StepActions onBack={onBack} onSkip={onSkip} backLabel={savedDetails ? 'Cancel' : 'Back'} />
      ) : (
        <div className="mt-7 flex flex-wrap justify-end gap-3 text-label-lg">
          <button
            type="button"
            onClick={onBack}
            className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-4 hover:bg-surface-container-low"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-4 text-white hover:bg-primary"
          >
            Save changes
          </button>
        </div>
      )}
    </form>
  );
}

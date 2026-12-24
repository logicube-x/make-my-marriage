export function StepActions({
  onBack,
  onSkip,
  finalStep = false,
  disabled = false,
  backLabel = 'Back',
}: {
  onBack: () => void;
  onSkip: () => void;
  finalStep?: boolean;
  disabled?: boolean;
  backLabel?: string;
}) {
  return (
    <div className="mt-auto grid grid-cols-2 items-center gap-x-4 gap-y-3 pt-7 text-label-lg sm:pt-8">
      <button
        type="button"
        onClick={onBack}
        className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 justify-self-start rounded-xl text-on-surface-variant hover:text-primary sm:border sm:border-outline-variant sm:bg-white sm:px-5 sm:py-3 sm:text-on-surface sm:hover:bg-surface-container-low ${finalStep ? '' : 'sm:max-lg:w-3/4'}`}
      >
        {backLabel === 'Back' && <span aria-hidden="true">←</span>} {backLabel}
      </button>
      <button
        type="submit"
        disabled={disabled}
        className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary-container px-6 py-3 text-on-primary shadow-sm enabled:hover:bg-primary disabled:cursor-not-allowed disabled:bg-[#e3e2df] disabled:text-on-surface-variant max-sm:order-first max-sm:col-span-2 sm:justify-self-end ${finalStep ? 'max-sm:min-h-12' : 'max-lg:min-h-12 sm:max-lg:w-full'}`}
      >
        {finalStep ? 'Review suggestions' : 'Continue'} <span aria-hidden="true">→</span>
      </button>
      <button
        type="button"
        onClick={onSkip}
        className={`min-h-11 cursor-pointer justify-self-end text-on-surface-variant hover:text-primary sm:col-span-2 sm:justify-self-center ${finalStep ? 'sm:text-body-sm sm:underline sm:decoration-outline-variant sm:underline-offset-4' : 'lg:text-label-md'}`}
      >
        {finalStep ? 'Skip template' : 'Skip for now'}
      </button>
    </div>
  );
}

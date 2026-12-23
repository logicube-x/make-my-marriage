'use client';

import { catchError } from 'next/error';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { RoleSelection } from '@/modules/onboarding/components/role-selection';
import { WeddingDetails } from '@/modules/onboarding/components/wedding-details';
import { WorkspacePreview } from '@/modules/onboarding/components/workspace-preview';
import {
  emptyDetails,
  type Details,
  type SaveAction,
  type SavedSetup,
  type Tradition,
  type PlanningRole,
} from '@/modules/onboarding/onboarding.types';
import { TraditionSelection } from '@/modules/onboarding/components/tradition-selection';

// Keep the setup state above the boundary so recovery never needs a page reload.
const PreviewBoundary = catchError(({ onBack }: { onBack: () => void }, { reset }) => (
  <main className="m-auto max-w-md p-6 text-center">
    <div role="alert">
      <h1 className="font-display text-headline-md text-primary">The dashboard couldn’t open</h1>
      <p className="mt-2 text-body-md text-on-surface-variant">
        Your setup is still here. Try again or go back to review your choices.
      </p>
    </div>
    <div className="mt-6 flex flex-wrap justify-center gap-3 text-label-lg">
      <button
        type="button"
        onClick={onBack}
        className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-4 hover:bg-surface-container-low"
      >
        Back to setup
      </button>
      <button
        type="button"
        onClick={reset}
        className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-4 text-white hover:bg-primary"
      >
        Try again
      </button>
    </div>
  </main>
));

const steps = {
  1: {
    title: 'Who’s planning the wedding?',
    description: 'Tell us your role so we can personalise your planning experience.',
    layout: 'max-w-[568px] pt-10 sm:py-16 lg:max-w-[688px] lg:py-10',
    intro: 'mb-8 sm:mb-10 lg:mb-9',
  },
  2: {
    title: 'Tell us about your wedding',
    description:
      'Share a few details to personalise your planning space. You can always update these later.',
    layout: 'max-w-md pt-8 sm:max-w-[560px] sm:py-12 lg:py-10',
    intro: 'mb-7 sm:mb-8',
  },
  3: {
    title: 'Choose your wedding tradition',
    description:
      "We'll suggest wedding functions and planning tasks based on your selection. You can customise everything later.",
    layout: 'max-w-md pt-7 sm:max-w-[560px] sm:pt-6 sm:pb-16 lg:max-w-[720px] lg:py-8',
    intro: 'mb-6 sm:mb-8 lg:text-center',
  },
};

type Step = keyof typeof steps;

function StepHeader({ step }: { step: Step }) {
  return (
    <header
      className={`mx-auto flex w-full items-center justify-between gap-3 px-6 sm:py-6 lg:max-w-7xl lg:px-8 ${
        step === 1
          ? 'max-w-4xl pt-6 sm:px-10'
          : step === 2
            ? 'max-w-md pt-7 sm:max-w-5xl'
            : 'max-w-md pt-5 sm:max-w-3xl sm:px-8'
      }`}
    >
      <Link
        href="/"
        className={`flex items-center gap-2.5 font-display tracking-tight text-primary sm:gap-3 sm:text-headline-md ${step === 1 ? 'text-headline-md max-[360px]:text-[23px]' : 'text-[18px] max-[360px]:gap-1.5'}`}
      >
        <span
          className={`size-8 shrink-0 place-items-center rounded-lg bg-primary-container text-on-primary sm:size-9 lg:grid ${step === 1 ? 'hidden' : step === 3 ? 'grid sm:hidden' : 'grid'}`}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-current">
            <path d="M12 21 3.7 12.8C-1.7 7.2 5.4-.8 12 5.3 18.6-.8 25.7 7.2 20.3 12.8Z" />
          </svg>
        </span>
        Make My Marriage
      </Link>
      <div className="flex shrink-0 flex-col items-end gap-1.5 text-label-md text-on-surface-variant sm:gap-2">
        Step {step} of 3
        <div
          aria-hidden="true"
          className={`flex gap-1.5 ${step === 3 ? 'w-[68px] sm:w-24' : 'w-[84px] sm:w-[108px] lg:w-36'}`}
        >
          {[1, 2, 3].map((index) => (
            <span
              key={index}
              className={`h-1.5 flex-1 rounded-full ${step === 1 ? 'lg:h-1' : ''} ${index <= step ? 'bg-primary-container' : 'bg-[#e3e2df]'}`}
            />
          ))}
        </div>
      </div>
    </header>
  );
}

export function OnboardingFlow({
  fullName,
  initial,
  saveAction,
}: {
  fullName: string;
  initial: SavedSetup | null;
  saveAction: SaveAction;
}) {
  const [saved, setSaved] = useState(initial);
  const [step, setStep] = useState<Step | 'preview'>(initial ? 'preview' : 1);
  const [role, setRole] = useState<PlanningRole | null>(initial?.creator ?? null);
  const [details, setDetails] = useState(initial?.details ?? emptyDetails);
  const [skipDetails, setSkipDetails] = useState(false);
  const [tradition, setTradition] = useState<Tradition | null>(initial?.tradition ?? null);
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  function save(next: Details, choice: Tradition | null, onSuccess?: () => void) {
    if (!role || saving) return;
    setError('');
    startSaving(async () => {
      try {
        const result = await saveAction(
          { creator: role, details: next, tradition: choice },
          saved?.rev ?? null,
        );
        if ('error' in result) {
          setError(result.error);
          return;
        }
        setSaved(result.saved);
        setDetails(result.saved.details);
        setSkipDetails(false);
        setTradition(result.saved.tradition);
        setStep('preview');
        onSuccess?.();
      } catch {
        setError('Could not confirm the save. Check your connection and try again.');
      }
    });
  }

  function backFromDetails() {
    setError('');
    if (!saved) return setStep(1);
    setDetails(saved.details);
    setSkipDetails(false);
    setTradition(saved.tradition);
    setStep('preview');
  }

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  if (step === 'preview') {
    return (
      <PreviewBoundary onBack={() => setStep(3)}>
        <WorkspacePreview
          fullName={fullName}
          details={details}
          tradition={tradition}
          onEdit={setStep}
          saving={saving}
          error={error}
          clearError={() => setError('')}
          onSaveDetails={(updated, close) => save(updated, tradition, close)}
        />
      </PreviewBoundary>
    );
  }

  const { title, description, layout, intro } = steps[step];
  return (
    <>
      <StepHeader step={step} />
      <main className={`mx-auto flex w-full flex-1 flex-col justify-center px-6 pb-8 ${layout}`}>
        <div className={intro}>
          <h1
            ref={heading}
            tabIndex={-1}
            className={`mb-2 font-display text-headline-lg-mobile outline-none sm:mb-3 sm:text-headline-lg ${step === 3 ? 'text-primary' : step === 1 ? 'max-sm:mb-2.5 sm:max-lg:text-primary' : ''}`}
          >
            {title}
          </h1>
          <p
            className={`text-body-md text-on-surface-variant sm:text-body-lg ${step === 3 ? 'lg:mx-auto lg:max-w-lg' : ''}`}
          >
            {description}
          </p>
        </div>
        {step === 1 && (
          <RoleSelection selected={role} onSelect={setRole} onContinue={() => setStep(2)} />
        )}
        {step === 2 && (
          <WeddingDetails
            details={details}
            savedDetails={saved?.details}
            onChange={setDetails}
            onBack={backFromDetails}
            onSubmit={() => {
              setSkipDetails(false);
              setStep(3);
            }}
            onSkip={() => {
              setSkipDetails(true);
              setStep(3);
            }}
          />
        )}
        {step === 3 && (
          <fieldset disabled={saving} aria-busy={saving} className="min-w-0">
            <TraditionSelection
              selected={tradition}
              onSelect={setTradition}
              onBack={() => {
                setError('');
                setStep(2);
              }}
              onFinish={(choice) =>
                save(skipDetails ? (saved?.details ?? emptyDetails) : details, choice)
              }
            />
            {saving && (
              <p role="status" className="mt-3 text-center">
                Saving wedding details…
              </p>
            )}
            {error && (
              <p role="alert" className="mt-3 text-error">
                {error}
              </p>
            )}
          </fieldset>
        )}
      </main>
    </>
  );
}

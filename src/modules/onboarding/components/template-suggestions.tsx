import { useRef, useState } from 'react';
import type { Tradition } from '@/modules/onboarding/onboarding.types';
import { weddingTemplates, type SuggestionDraft } from '@/modules/onboarding/wedding-templates';

const paths = {
  diamond: 'M3 9l4-5h10l4 5-9 12Z M3 9h18M9 9l3 12 3-12-3-5Z',
  spa: 'M12 21C6 21 2 16 2 9c6 1 10 5 10 12Zm0 0c6 0 10-5 10-12-6 1-10 5-10 12ZM7 11Q8 6 12 3Q16 6 17 11',
  mosque:
    'M2 21V10h3v11M19 21V10h3v11H2M5 14h14M8 14c-4-6 2-6 4-10 2 4 8 4 4 10M10 21v-2a2 2 0 0 1 4 0v2M3.5 7V5m17 2V5',
  diversity_1:
    'M12 13a3 3 0 1 0 0-6 3 3 0 1 0 0 6ZM6 21c0-7 12-7 12 0ZM6 6a2 2 0 1 0 0 4m12 0a2 2 0 1 0 0-4M6 14q-5 0-5 5h2m15-5q5 0 5 5h-2',
  dining: 'M4 3v5a3 3 0 0 0 6 0V3M7 3v18M19 21V3q-5 2-5 11h5',
  local_florist:
    'M12 21v-9M12 21q-7 0-8-6 7 0 8 6Zm0 0q7 0 8-6-7 0-8 6ZM9 5a3 3 0 1 1 6 0 3 3 0 1 1 0 6 3 3 0 1 1-6 0 3 3 0 1 1 0-6Z',
  music_note:
    'M10 17V5l10-2v12M10 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm10-2a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  celebration: 'M3 21 8 7l9 9ZM6 13l5 5M12 6l1-4m3 6 4-4m-2 8 4-1',
  temple_hindu: 'M3 21v-6h18v6H3ZM6 15l2-4h8l2 4M9 11l1-4h4l1 4M12 7V2l4 1-4 1M10 21v-3h4v3',
  redeem: 'M3 8h18v4H3ZM5 12v9h14v-9M12 8v13M12 8C1 8 7-4 12 8c11 0 5-12 0 0Z',
  event_note: 'M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M7 14h10M7 17h5',
  church: 'M12 2v6M9 4h6M6 21v-9l6-4 6 4v9H6ZM10 21v-4a2 2 0 0 1 4 0v4M6 14l-4 2v5h20v-5l-4-2',
  handshake:
    'M2 10l5-5 5 2 5-2 5 5-5 6M2 10l9 10q2 1 3-1l4-4-5-5-3 2q-3 0-2-2l4-3M10 15l4 4m-1-6 4 4',
  auto_awesome: 'M10 3Q10 12 2 13q8 1 8 9 1-8 9-9-8-1-9-10ZM19 2v6m-3-3h6',
  account_balance: 'M2 9l10-6 10 6H2ZM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
  history_edu: 'M4 5h8M4 5v16h15v-7M8 16l2-5 9-9 3 3-9 9Z',
  checklist: 'M3 6l2 2 4-5m3 3h9M3 16l2 2 4-5m3 3h9',
};

function SuggestionIcon({ icon }: { icon: keyof typeof paths | 'restaurant' }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-outline-variant/50 bg-white text-primary-container max-[360px]:size-8">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5 fill-none stroke-current"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={paths[icon === 'restaurant' ? 'dining' : icon]} />
      </svg>
    </span>
  );
}

export function TemplateSuggestions({
  tradition,
  draft,
  onChange,
  onBack,
  onFinish,
  saving,
  error,
}: {
  tradition: Tradition;
  draft: SuggestionDraft;
  onChange: (draft: SuggestionDraft) => void;
  onBack: () => void;
  onFinish: (blank: boolean) => void;
  saving: boolean;
  error: string;
}) {
  const [invalid, setInvalid] = useState('');
  const [blank, setBlank] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const template = weddingTemplates[tradition];
  const functions = [
    ...template.functions,
    ...draft.custom.map((name) => ({
      name,
      icon: 'event_note' as const,
      description: 'Custom function',
    })),
  ];
  const selected = functions.length - draft.omitted.length;
  const all = selected === functions.length;

  function closeInput(changes: Partial<SuggestionDraft> = {}) {
    setInvalid('');
    onChange({ ...draft, ...changes, input: null });
    requestAnimationFrame(() => addButton.current?.focus());
  }

  function addFunction() {
    const name = draft.input?.trim().replace(/\s+/g, ' ');
    if (functions.length >= 50)
      return setInvalid('You can include up to 50 functions per template.');
    if (!name) return setInvalid('Enter a function name.');
    if (functions.some((item) => item.name.toLowerCase() === name.toLowerCase()))
      return setInvalid('This function is already on your list.');
    closeInput({ custom: [...draft.custom, name] });
  }

  function finish(skip: boolean) {
    setBlank(skip);
    onFinish(skip);
  }

  return (
    <>
      <p className="mt-3 text-body-md text-on-surface-variant sm:text-body-lg">
        We’ve suggested some wedding functions based on your tradition. Choose the ones you’d like
        to include. You can add more later.
      </p>
      <fieldset
        disabled={saving}
        aria-busy={saving}
        className="mt-4 min-w-0 disabled:opacity-70 [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed"
      >
        <div className="flex flex-wrap items-center gap-3 text-label-md">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary-fixed-dim/50 bg-primary-fixed/60 px-3 py-1 text-primary-container">
            <span className="size-1.5 rounded-full bg-primary-container" />
            {tradition} Wedding
          </span>
          <button
            type="button"
            onClick={onBack}
            className="py-2 text-on-surface-variant underline decoration-outline-variant underline-offset-4 hover:text-primary"
          >
            Change tradition
          </button>
        </div>
        <section aria-labelledby="functions-heading" className="mt-7">
          <div className="mb-4 grid grid-cols-[1fr_auto] items-end gap-x-3 sm:grid-cols-[1fr_auto_auto] sm:items-center">
            <h2 id="functions-heading" className="text-title-md">
              Which functions are you planning?
            </h2>
            <span role="status" className="text-body-sm text-on-surface-variant max-sm:row-start-2">
              {selected} of {functions.length} selected
            </span>
            <button
              type="button"
              onClick={() =>
                onChange({ ...draft, omitted: all ? functions.map((item) => item.name) : [] })
              }
              className="py-1 text-label-md text-primary-container hover:underline max-sm:row-span-2 sm:text-label-lg"
            >
              {all ? 'Deselect all' : 'Select all'}
            </button>
          </div>
          <div className="space-y-3">
            {functions.map(({ name, icon, description }) => (
              <label
                key={name}
                className="flex cursor-pointer items-start gap-3.5 rounded-xl border border-outline-variant bg-white p-4 hover:border-primary-container has-checked:border-primary-container has-checked:bg-primary-fixed/35 has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-primary-container max-[360px]:gap-2 max-[360px]:p-3 sm:items-center sm:gap-4"
              >
                <SuggestionIcon icon={icon} />
                <span className="min-w-0 flex-1 break-words">
                  <span className="block text-label-lg">{name}</span>
                  <span className="block text-body-sm text-on-surface-variant">{description}</span>
                </span>
                <input
                  type="checkbox"
                  className="size-5 shrink-0 cursor-pointer rounded-md accent-primary-container"
                  checked={!draft.omitted.includes(name)}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      omitted: e.target.checked
                        ? draft.omitted.filter((item) => item !== name)
                        : [...draft.omitted, name],
                    })
                  }
                />
              </label>
            ))}
          </div>
          {draft.input === null ? (
            <button
              ref={addButton}
              type="button"
              onClick={() => onChange({ ...draft, input: '' })}
              className="mt-3 w-full rounded-xl border border-dashed border-outline-variant py-3.5 text-label-lg text-on-surface-variant hover:border-primary-container"
            >
              <span aria-hidden="true">＋ </span>Add another function
            </button>
          ) : (
            <form
              className="mt-3 rounded-xl border border-outline-variant bg-white p-4"
              onSubmit={(event) => {
                event.preventDefault();
                addFunction();
              }}
            >
              <label htmlFor="custom-function" className="text-label-lg">
                Function name
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <input
                  id="custom-function"
                  autoFocus
                  maxLength={100}
                  value={draft.input}
                  onChange={(event) => {
                    setInvalid('');
                    onChange({ ...draft, input: event.target.value });
                  }}
                  aria-invalid={!!invalid}
                  aria-describedby={invalid ? 'function-error' : undefined}
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-outline-variant px-3 text-body-lg aria-invalid:border-error max-sm:basis-full"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-primary-container px-5 py-2.5 text-label-lg text-white"
                >
                  Add
                </button>
                <button
                  type="button"
                  className="px-2 py-2 text-label-lg"
                  onClick={() => closeInput()}
                >
                  Cancel
                </button>
              </div>
              {invalid && (
                <p id="function-error" role="alert" className="mt-2 text-body-sm text-error">
                  {invalid}
                </p>
              )}
            </form>
          )}
        </section>
        <section className="mt-9 rounded-2xl border border-outline-variant/60 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3.5">
            <span className="hidden sm:block">
              <SuggestionIcon icon="checklist" />
            </span>
            <div className="flex-1">
              <h2 id="checklist-title" className="text-label-lg">
                Create my planning checklist
              </h2>
              <p className="mt-1 text-body-sm text-on-surface-variant">
                Preview suggested tasks to help you organise your celebrations.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-labelledby="checklist-title"
              aria-checked={draft.checklist}
              className="mt-1 flex h-6 w-11 shrink-0 items-center rounded-full bg-outline p-0.5 aria-checked:justify-end aria-checked:bg-primary-container"
              onClick={() => onChange({ ...draft, checklist: !draft.checklist })}
            >
              <span className="size-5 rounded-full bg-white shadow" />
            </button>
          </div>
          {draft.checklist && (
            <details className="group mt-4 border-t border-outline-variant/40 pt-3">
              <summary className="flex cursor-pointer list-none items-center gap-2 py-1 text-label-md text-primary-container">
                Preview suggested tasks{' '}
                <span
                  aria-hidden="true"
                  className="size-2 rotate-45 border-r border-b group-open:rotate-225"
                />
              </summary>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-body-sm text-on-surface-variant marker:text-secondary">
                {template.tasks.map((task) => (
                  <li key={task.templateKey}>{task.title}</li>
                ))}
              </ul>
            </details>
          )}
        </section>
        <p className="mt-4 text-body-sm text-on-surface-variant">
          Your selections will be saved. Applying or skipping a template keeps existing events and
          tasks. New checklist tasks are due seven days before the wedding once a date is set.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 text-label-lg">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl px-2 py-3 sm:border sm:border-outline-variant sm:bg-white sm:px-5"
          >
            <span aria-hidden="true">← </span>Back
          </button>
          <button
            type="button"
            disabled={draft.input !== null}
            onClick={() => finish(false)}
            className="rounded-xl bg-primary-container px-6 py-3 text-white hover:bg-primary disabled:opacity-50 max-sm:order-first max-sm:w-full"
          >
            Create my wedding plan <span aria-hidden="true">→</span>
          </button>
          <button
            type="button"
            onClick={() => finish(true)}
            className="py-2 text-center text-body-sm text-on-surface-variant underline underline-offset-4 max-[360px]:w-full sm:w-full"
          >
            Skip template
          </button>
        </div>
      </fieldset>
      {saving && (
        <p role="status" className="mt-3 text-center text-label-lg text-primary">
          Saving wedding setup…
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl bg-error-container p-4 text-body-md text-on-error-container"
        >
          {error}{' '}
          <button
            type="button"
            disabled={saving}
            onClick={() => finish(blank)}
            className="cursor-pointer font-bold underline"
          >
            Retry
          </button>
        </div>
      )}
    </>
  );
}

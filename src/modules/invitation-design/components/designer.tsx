'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  copyLimits,
  defaultDesign,
  parseDesign,
  templates,
  type Design,
  type Template,
} from '../design.schema';
import { previewDesignAction, saveDesignAction, loadDesignerAction } from '../design.actions';
import type { Card } from '../card-renderer';
import { CardView } from './card-view';
import { PhotoPicker } from './photo-picker';

const styles = {
  'royal-rajwada': ['Royal Rajwada', 'Maroon & antique gold palace arches'],
  'garden-bloom': ['Garden Bloom', 'Soft sage & ivory botanical linework'],
  'modern-minimal': ['Modern Minimal', 'Warm white, charcoal & fine linework'],
} as const;
const primary =
  'min-h-11 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-sm font-semibold text-white hover:bg-primary disabled:opacity-50';
const secondary =
  'min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm font-semibold text-primary hover:bg-surface-container-low disabled:opacity-50';
const panel = 'space-y-4 rounded-2xl border border-outline-variant bg-white p-4 sm:p-5';
const field = 'mt-2 w-full rounded-xl border border-outline-variant p-3 text-sm font-normal';
type Snapshot = { draft: Design; rev: number; publishedAt: string | null; photoUrl: string | null };
type Props = {
  initial: Snapshot;
  couple: string;
  date: string;
  families: { id: string; label: string; style: string }[];
};

function general(d: Design, couple: string, date: string): Card {
  const { photoId, ...artwork } = d;
  return { artwork, hasPhoto: !!photoId, couple, date, greeting: '', functions: [] };
}
function TemplateSample({ id, couple, date }: { id: Template; couple: string; date: string }) {
  const card = useMemo(
    () => general({ ...defaultDesign(id), message: '', closing: '' }, couple, date),
    [id, couple, date],
  );
  return <CardView card={card} photoUrl={null} />;
}

export function Designer({ initial, couple, date, families }: Props) {
  const [step, setStep] = useState<'choose' | 'edit' | 'preview'>(initial.rev ? 'edit' : 'choose');
  const [saved, setSaved] = useState(initial);
  const [design, setDesign] = useState(initial.draft);
  const [photo, setPhoto] = useState(initial.photoUrl);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [family, setFamily] = useState(families[0]?.id ?? '');
  const [preview, setPreview] = useState<{ card: Card; photoUrl: string | null } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dirty = JSON.stringify(design) !== JSON.stringify(saved.draft);
  const valid = parseDesign(design);
  const card = useMemo(() => general(design, couple, date), [design, couple, date]);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function edit(patch: Partial<Design>) {
    setDesign((d) => ({ ...d, ...patch }));
    setNotice('');
    setError('');
  }
  function select(id: Template) {
    if (design.template === id) return;
    const { background, text, accent, font } = defaultDesign(id);
    edit({ template: id, background, text, accent, font });
  }
  function go(next: typeof step) {
    setStep(next);
    window.scrollTo(0, 0);
  }
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await task();
    } catch {
      setError('Connection interrupted. Your edits are still here. Try again.');
    } finally {
      setBusy(false);
    }
  }
  function save(mode: 'PUBLISH' | 'SAVE') {
    dialog.current?.close();
    void run(async () => {
      const result = await saveDesignAction(saved.rev, design, mode);
      if (!result.ok) {
        if (result.code === 'REVISION_CONFLICT') setConflict(true);
        else
          setError(
            result.code === 'PHOTO_UNAVAILABLE'
              ? 'Photo unavailable. Replace or remove it.'
              : 'Unable to save. Check your details and sign-in.',
          );
        return;
      }
      const { rev, draft, published } = result.data;
      setSaved({
        draft,
        rev,
        photoUrl: photo,
        publishedAt: published ? new Date().toISOString() : saved.publishedAt,
      });
      setDesign((current) => (current === design ? draft : current));
      setNotice(
        published
          ? 'Published. Guests will see this card when they open their invitation. No email was sent.'
          : 'Draft saved. Only your planning team can see these changes.',
      );
    });
  }
  function reload() {
    if (!window.confirm('Discard your edits and load the latest saved design?')) return;
    void run(async () => {
      const latest = await loadDesignerAction();
      if (!latest.ok) {
        setError('Unable to load the latest design.');
        return;
      }
      setSaved(latest.data);
      setDesign(latest.data.draft);
      setPhoto(latest.data.photoUrl);
      setConflict(false);
    });
  }
  function showPreview(id: string) {
    setFamily(id);
    setPreview(null);
    if (!id) {
      setError('Add a household with invited functions to preview.');
      return;
    }
    void run(async () => {
      const response = await previewDesignAction(id, design);
      if (!response.ok) {
        setError('Unable to preview this household. Check its invited functions.');
        return;
      }
      setPreview(response.data);
      go('preview');
    });
  }
  const actions = (
    <div className="flex items-center justify-center gap-2">
      <button
        className={secondary}
        disabled={busy || !valid || conflict}
        onClick={() => save('SAVE')}
      >
        Save draft
      </button>
      <button className={secondary} disabled={busy || !valid} onClick={() => showPreview(family)}>
        Preview
      </button>
      <button
        className={primary}
        disabled={busy || !valid || conflict}
        onClick={() => dialog.current?.showModal()}
      >
        Publish
      </button>
    </div>
  );
  const back = (
    <Link
      href="/invitations"
      onClick={(e) => {
        if (dirty && !window.confirm('Leave without saving changes?')) e.preventDefault();
      }}
      className="text-sm font-medium text-secondary hover:underline"
    >
      ← Invitations
    </Link>
  );
  return (
    <div className="min-w-0 flex-1">
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant bg-white px-4 py-3 sm:px-6">
        {step === 'preview' ? (
          <button
            className={secondary}
            disabled={busy}
            onClick={() => {
              go('edit');
              setError('');
            }}
          >
            <span aria-hidden>← </span>Back to editor
          </button>
        ) : (
          back
        )}
        <h1 className="text-base font-bold sm:text-lg">
          {step === 'choose'
            ? 'Choose a template'
            : step === 'edit'
              ? 'Edit invitation'
              : 'Preview & export'}
        </h1>
        {step === 'edit' && (
          <>
            <span className="text-xs text-secondary">
              {dirty ? 'Unsaved changes' : saved.rev ? 'Draft saved' : 'New design'}
            </span>
            <div className="hidden md:block">{actions}</div>
          </>
        )}
      </header>
      <main className="mx-auto max-w-[1200px] space-y-5 p-4 pb-28 sm:p-7 sm:pb-28">
        {busy && <p role="status">Working…</p>}
        {notice && (
          <p role="status" className="rounded-xl bg-secondary-container p-4">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-error-container p-4">
            {error}
          </p>
        )}
        {conflict && step === 'edit' && (
          <div className="rounded-xl bg-tertiary-fixed p-4" role="alert">
            Another editor saved a newer version. Your changes are still here.{' '}
            <button className={secondary} disabled={busy} onClick={reload}>
              Reload latest
            </button>
          </div>
        )}
        {step === 'choose' && (
          <>
            <div>
              <h2 className="font-display text-4xl text-primary sm:text-5xl">
                Digital Invitation Designer
              </h2>
              <p className="mt-2 text-on-surface-variant">
                Choose a template to begin designing your digital wedding invitation.
              </p>
            </div>
            <div className="grid gap-5 md:grid-cols-3">
              {templates.map((id) => (
                <button
                  key={id}
                  aria-pressed={id === design.template}
                  onClick={() => select(id)}
                  className="relative min-w-0 cursor-pointer self-start rounded-2xl border border-outline-variant bg-white p-3 text-left transition hover:shadow-lg aria-pressed:ring-2 aria-pressed:ring-secondary"
                >
                  <TemplateSample id={id} couple={couple} date={date} />
                  {id === design.template && (
                    <span className="absolute top-6 right-6 rounded-full bg-secondary-container px-3 py-1 text-xs font-semibold text-primary">
                      ✓ Selected
                    </span>
                  )}
                  <span className="mt-4 block text-lg font-semibold">{styles[id][0]}</span>
                  <span className="text-sm text-on-surface-variant">{styles[id][1]}</span>
                </button>
              ))}
            </div>
            <div className="sticky bottom-0 flex justify-end gap-3 border-t border-outline-variant bg-surface py-4">
              <Link className={secondary} href="/invitations">
                Cancel
              </Link>
              <button className={primary} onClick={() => go('edit')}>
                Continue →
              </button>
            </div>
          </>
        )}
        {step === 'edit' && (
          <>
            <div className="grid items-start gap-6 md:grid-cols-[minmax(290px,400px)_minmax(0,1fr)]">
              <div className="min-w-0 space-y-3 md:sticky md:top-28 md:col-start-2 md:row-start-1">
                <p className="text-center text-xs font-bold tracking-widest text-secondary uppercase">
                  Live preview
                </p>
                <CardView card={card} photoUrl={photo} />
                <p className="text-center text-xs text-on-surface-variant">
                  Preview a household to see its greeting and invited functions.
                </p>
              </div>
              <fieldset disabled={busy} className="min-w-0 space-y-4 md:col-start-1 md:row-start-1">
                <details open className={panel}>
                  <summary className="cursor-pointer font-semibold">Template & colours</summary>
                  <div className="grid grid-cols-3 gap-2">
                    {templates.map((id) => (
                      <button
                        key={id}
                        aria-pressed={design.template === id}
                        onClick={() => select(id)}
                        className="cursor-pointer rounded-xl border border-outline-variant p-2 text-xs aria-pressed:ring-2 aria-pressed:ring-secondary"
                      >
                        <span
                          className="mb-2 block rounded-lg py-3 font-display text-2xl"
                          style={{
                            background: defaultDesign(id).background,
                            color: defaultDesign(id).text,
                          }}
                        >
                          Aa
                        </span>
                        {styles[id][0]}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {(['background', 'text', 'accent'] as const).map((k) => (
                      <label key={k} className="text-xs font-semibold capitalize">
                        {k}
                        <input
                          type="color"
                          className="mt-1 block h-10 w-full cursor-pointer"
                          value={design[k]}
                          onChange={(e) => edit({ [k]: e.target.value })}
                        />
                        <span className="font-normal uppercase">{design[k]}</span>
                      </label>
                    ))}
                  </div>
                  {!parseDesign({
                    ...defaultDesign(),
                    background: design.background,
                    text: design.text,
                  }) && (
                    <p role="alert" className="text-sm text-error">
                      Choose more contrast between text and background.
                    </p>
                  )}
                </details>
                <details open className={panel}>
                  <summary className="cursor-pointer font-semibold">Typography & photo</summary>
                  <label className="block text-sm">
                    Display font
                    <select
                      className={field}
                      value={design.font}
                      onChange={(e) =>
                        edit({ font: e.target.value === 'serif' ? 'serif' : 'sans-serif' })
                      }
                    >
                      <option value="serif">Instrument Serif</option>
                      <option value="sans-serif">Manrope</option>
                    </select>
                  </label>
                  <PhotoPicker
                    selected={!!design.photoId}
                    choose={(photoId, url) => {
                      edit({ photoId });
                      setPhoto(url);
                    }}
                  />
                </details>
                <details open className={panel}>
                  <summary className="cursor-pointer font-semibold">Invitation wording</summary>
                  {(['opening', 'message', 'closing'] as const).map((k) => (
                    <label key={k} className="block text-sm font-medium">
                      {k === 'message'
                        ? 'Invitation message'
                        : k === 'opening'
                          ? 'Opening line'
                          : 'Closing line'}
                      <textarea
                        className={field}
                        rows={k === 'message' ? 4 : 2}
                        maxLength={copyLimits[k]}
                        required={k === 'message'}
                        value={design[k]}
                        onChange={(e) => edit({ [k]: e.target.value })}
                      />
                    </label>
                  ))}
                  {!design.message.trim() && <p role="alert">Enter an invitation message.</p>}
                </details>
                <details className={panel}>
                  <summary className="cursor-pointer font-semibold">
                    Wedding details (read-only)
                  </summary>
                  <p className="[overflow-wrap:anywhere]">
                    {couple} · {date}
                  </p>
                  <Link href="/events" className="underline">
                    View functions
                  </Link>
                </details>
              </fieldset>
            </div>
            <div className="fixed inset-x-0 bottom-0 z-10 border-t border-outline-variant bg-white py-3 md:hidden">
              {actions}
            </div>
            <dialog
              ref={dialog}
              className="m-auto max-w-[min(92vw,440px)] space-y-4 rounded-2xl p-6 backdrop:bg-black/40"
            >
              <h2 className="font-display text-3xl">Publish this invitation?</h2>
              <p>
                This changes the card on all active family invitations. Each family sees only its
                own functions. Publishing sends no email.
              </p>
              <div className="flex justify-end gap-2">
                <button className={secondary} onClick={() => dialog.current?.close()}>
                  Cancel
                </button>
                <button className={primary} onClick={() => save('PUBLISH')}>
                  Publish invitation
                </button>
              </div>
            </dialog>
          </>
        )}
        {step === 'preview' && (
          <>
            <div className="mx-auto max-w-xl space-y-4">
              <p className="rounded-xl bg-secondary-container p-3 text-center text-sm">
                Preview mode · RSVP is disabled
              </p>
              <label className="block text-sm font-semibold">
                Previewing for household
                <select
                  className={field}
                  disabled={busy}
                  value={family}
                  onChange={(e) => showPreview(e.target.value)}
                >
                  {families.map((f) => (
                    <option value={f.id} key={f.id}>
                      {f.label} ({f.style === 'NAMED' ? 'Personalised' : 'General'})
                    </option>
                  ))}
                </select>
              </label>
              {preview && <CardView key={family} {...preview} exportable />}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

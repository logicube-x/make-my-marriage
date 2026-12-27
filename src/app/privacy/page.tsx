import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy Policy — Make My Marriage',
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 text-body-md text-on-surface sm:py-16">
      <Link href="/" className="text-label-lg text-primary-container hover:underline">
        ← Back to Make My Marriage
      </Link>
      <h1 className="mt-6 font-display text-headline-lg text-primary">Privacy Policy</h1>
      <p className="mt-2 text-body-sm text-on-surface-variant">Last updated: 27 December 2026</p>

      <div className="mt-8 space-y-6 leading-relaxed text-on-surface-variant">
        <section>
          <h2 className="text-title-md text-primary">What we collect</h2>
          <p className="mt-2">
            When you create an account with email or Google Sign-In, we store your name, verified
            email address, and (for Google Sign-In) your Google account identifier. We only request
            basic Google profile access (<code>openid</code>, <code>email</code>, and{' '}
            <code>profile</code>). We do not access your Gmail inbox, contacts, or Drive files.
          </p>
        </section>

        <section>
          <h2 className="text-title-md text-primary">Wedding planning data</h2>
          <p className="mt-2">
            Events, tasks, expenses, website content, and guest household details you enter are
            stored securely to provide your shared wedding workspace. Guests access invitations and
            livestreams using private scoped links without creating an account.
          </p>
        </section>

        <section>
          <h2 className="text-title-md text-primary">How we use your information</h2>
          <p className="mt-2">
            Your data is used only to authenticate your account, operate your wedding workspace, and
            send invitations, verification codes, reminders, or schedule updates that you trigger.
            We never sell your personal information or share it with third-party advertisers.
          </p>
        </section>

        <section>
          <h2 className="text-title-md text-primary">Sessions and security</h2>
          <p className="mt-2">
            Authentication uses HTTP-only, secure session cookies and encrypted transport (HTTPS).
            Private invitation and team invite links are stored only as cryptographic digests.
          </p>
        </section>

        <section>
          <h2 className="text-title-md text-primary">Contact &amp; deletion requests</h2>
          <p className="mt-2">
            You can remove individual households, events, tasks, or expenses directly in the app.
            For account deletion or privacy questions, contact the organiser or administrator who
            operates this deployment.
          </p>
        </section>
      </div>
    </main>
  );
}

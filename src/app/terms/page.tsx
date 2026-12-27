import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Terms of Service — Make My Marriage',
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 text-body-md text-on-surface sm:py-16">
      <Link href="/" className="text-label-lg text-primary-container hover:underline">
        ← Back to Make My Marriage
      </Link>
      <h1 className="mt-6 font-display text-headline-lg text-primary">Terms of Service</h1>
      <p className="mt-2 text-body-sm text-on-surface-variant">Last updated: 27 December 2026</p>

      <div className="mt-8 space-y-6 leading-relaxed text-on-surface-variant">
        <section>
          <h2 className="text-title-md text-primary">Using Make My Marriage</h2>
          <p className="mt-2">
            Make My Marriage provides a shared planning workspace for couples, authorised family
            members, and invited guests. You are responsible for keeping your account credentials
            and private invitation links secure.
          </p>
        </section>

        <section>
          <h2 className="text-title-md text-primary">Guest contacts &amp; invitations</h2>
          <p className="mt-2">
            Only add email addresses and send wedding invitations, reminders, or schedule updates to
            people who expect to hear from you regarding your wedding.
          </p>
        </section>

        <section>
          <h2 className="text-title-md text-primary">Availability</h2>
          <p className="mt-2">
            This deployment is provided on an as-is basis while features are actively developed. Do
            not rely on it as the sole copy of critical vendor contracts or payment receipts.
          </p>
        </section>

        <section>
          <h2 className="text-title-md text-primary">Acceptable use</h2>
          <p className="mt-2">
            Do not misuse the service to send unsolicited bulk email, attempt unauthorised access to
            another wedding workspace, or disrupt platform operations.
          </p>
        </section>
      </div>
    </main>
  );
}

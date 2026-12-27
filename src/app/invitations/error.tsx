'use client';

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto max-w-md p-8 text-center">
      <p role="alert">We couldn’t load your invitations.</p>
      <button
        onClick={() => retry()}
        className="mt-4 cursor-pointer rounded-xl bg-primary-container px-4 py-3 text-white"
      >
        Try again
      </button>
    </main>
  );
}

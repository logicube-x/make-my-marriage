'use client';

import Link from 'next/link';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { useRef, useState } from 'react';

const links = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#guest-experience', label: 'Guest experience' },
  { href: '#faqs', label: 'FAQs' },
];

export function HomeHeader({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <header
      className="sticky top-0 z-50 w-full bg-surface/90 backdrop-blur-md shadow-xs"
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between px-6 py-4">
        <a className="flex items-center gap-3 group" href="#home" onClick={() => setOpen(false)}>
          <svg
            aria-hidden="true"
            className="w-7 h-7 text-primary-container transition-transform duration-200 group-hover:scale-95"
            fill="none"
            viewBox="0 0 32 32"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle cx="12" cy="16" r="7.5" stroke="currentColor" strokeWidth="1.75"></circle>
            <circle cx="20" cy="16" r="7.5" stroke="currentColor" strokeWidth="1.75"></circle>
          </svg>
          <span className="font-display text-headline-md md:max-[880px]:text-[24px] text-primary tracking-tight">
            Make My Marriage
          </span>
        </a>
        <button
          type="button"
          ref={toggle}
          className="md:hidden p-2 leading-[22px] rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
          aria-expanded={open}
          aria-controls="home-navigation"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
        >
          <span className="symbol" aria-hidden="true">
            {open ? 'close' : 'menu'}
          </span>
        </button>
        <nav
          aria-label="Primary"
          id="home-navigation"
          className={`${open ? 'flex' : 'hidden'} w-full flex-col gap-3 pt-5 pb-2 md:contents`}
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-center min-[880px]:gap-8">
            {links.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className="py-2 md:py-0 text-on-surface-variant text-label-lg hover:text-primary transition-colors duration-200"
              >
                {label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-3 pt-3 md:pt-0">
            <Link
              onClick={() => setOpen(false)}
              className="flex-1 md:flex-none text-center px-4 md:max-[880px]:px-1 py-2.5 border border-outline-variant md:border-0 md:py-2 rounded-xl text-label-lg text-primary hover:bg-secondary-container/40 transition-colors duration-200"
              href={signedIn ? '/account' : '/login'}
            >
              {signedIn ? 'My account' : 'Sign in'}
            </Link>
            {signedIn ? (
              <LogoutButton />
            ) : (
              <Link
                onClick={() => setOpen(false)}
                className="flex-1 md:flex-none text-center px-2 min-[880px]:px-5 py-2.5 rounded-xl bg-primary-container text-on-primary text-label-lg hover:bg-primary transition-all duration-200 motion-safe:active:scale-95"
                href="/signup"
              >
                Start planning
              </Link>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}

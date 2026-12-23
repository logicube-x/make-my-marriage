import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import '@/styles/globals.css';

const manrope = localFont({ src: '../styles/fonts/manrope.woff2', weight: '400 700' });
const display = localFont({
  src: [
    { path: '../styles/fonts/instrument-serif.woff2', style: 'normal', weight: '400' },
    { path: '../styles/fonts/instrument-serif-italic.woff2', style: 'italic', weight: '400' },
  ],
  variable: '--instrument-serif',
});
const symbols = localFont({
  src: '../styles/fonts/material-symbols.woff2',
  weight: '300',
  variable: '--material-symbols',
  display: 'block',
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: 'Make My Marriage',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${manrope.className} ${display.variable} ${symbols.variable}`}>
        {children}
      </body>
    </html>
  );
}

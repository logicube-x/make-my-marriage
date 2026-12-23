'use client';

import { useState, type KeyboardEvent, type ReactNode } from 'react';

const tabs = ['Overview', 'Events', 'Tasks', 'Guests', 'Expenses'] as const;
type Tab = (typeof tabs)[number];
const navigation = [
  { label: 'Overview', icon: 'dashboard' },
  { label: 'Events', icon: 'event' },
  { label: 'Tasks', icon: 'check_circle' },
  { label: 'Guests', icon: 'group' },
  { label: 'Invitations', icon: 'mail' },
  { label: 'Expenses', icon: 'payments' },
  { label: 'Vendors', icon: 'storefront' },
  { label: 'Wedding website', icon: 'language' },
  { label: 'Photo gallery', icon: 'photo_library' },
  { label: 'Team', icon: 'diversity_3' },
  { label: 'Settings', icon: 'settings' },
] as const;

function isTab(label: string): label is Tab {
  return tabs.some((tab) => tab === label);
}

export function DashboardPreview({ panels }: { panels: Record<Tab, ReactNode> }) {
  const [active, setActive] = useState<Tab>('Overview');

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next;
    switch (event.key) {
      case 'ArrowLeft':
        next = (index + tabs.length - 1) % tabs.length;
        break;
      case 'ArrowRight':
        next = (index + 1) % tabs.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = tabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    setActive(tab);
    document.getElementById(`tab-${tab}`)?.focus();
  }

  return (
    <section
      aria-label="Wedding dashboard demo"
      className="pb-20 md:pb-24 px-4 sm:px-6"
      id="dashboard-preview"
    >
      <div className="max-w-[1200px] mx-auto">
        <div
          aria-label="Dashboard preview tabs"
          className="flex items-center justify-center flex-wrap gap-1.5 sm:gap-2 mb-5 pb-1"
          role="tablist"
        >
          {tabs.map((tab, index) => (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`tab-${tab}`}
              aria-selected={active === tab}
              aria-controls={`panel-${tab}`}
              tabIndex={active === tab ? 0 : -1}
              onClick={() => setActive(tab)}
              onKeyDown={(event) => navigate(event, index)}
              className="px-1 min-[390px]:px-1.5 min-[480px]:px-4 py-2 rounded-full text-label-lg max-[390px]:text-[12px] transition-colors duration-200 text-on-surface-variant hover:bg-surface-container aria-selected:bg-primary-container aria-selected:text-on-primary aria-selected:hover:bg-primary-container"
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="bg-surface-container-lowest rounded-[24px] border border-outline-variant/70 shadow-dashboard overflow-hidden">
          <div className="px-6 py-4 bg-surface-container-low/70 border-b border-outline-variant/50 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-title-md text-on-surface">Riya &amp; Kabir&apos;s Wedding</span>
              <span className="hidden sm:inline text-outline-variant">|</span>
              <span className="text-body-sm text-on-surface-variant flex items-center gap-1.5">
                <span aria-hidden="true" className="symbol text-[16px]">
                  calendar_today
                </span>
                14 February 2027
              </span>
              <span className="hidden sm:inline text-outline-variant">|</span>
              <span className="text-body-sm text-on-surface-variant flex items-center gap-1.5">
                <span aria-hidden="true" className="symbol text-[16px]">
                  location_on
                </span>
                Ahmedabad, Gujarat
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-body-sm text-on-surface-variant hidden md:inline">
                Good morning, Riya
              </span>
              <span className="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-fixed-variant text-label-md">
                42 days to go
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
            <aside className="hidden lg:block lg:col-span-3 border-r border-outline-variant/50 p-4 bg-surface-container-low/30">
              <nav aria-label="Workspace navigation" className="space-y-1">
                {navigation.map(({ label, icon }) => {
                  const content = (
                    <>
                      <span className="symbol text-[18px]" aria-hidden="true">
                        {icon}
                      </span>
                      {label}
                    </>
                  );
                  const row =
                    'w-full flex items-center gap-3 px-3 py-2 rounded-xl text-label-lg text-left text-on-surface-variant';
                  return isTab(label) ? (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={active === label}
                      aria-controls={`panel-${label}`}
                      onClick={() => setActive(label)}
                      className={`${row} transition-colors hover:bg-surface-container aria-pressed:bg-secondary-container/60 aria-pressed:text-primary aria-pressed:hover:bg-secondary-container/60`}
                    >
                      {content}
                    </button>
                  ) : (
                    <div key={label} className={row}>
                      {content}
                    </div>
                  );
                })}
              </nav>
            </aside>
            <div className="lg:col-span-9 min-w-0 p-3 min-[360px]:p-6">
              {tabs.map((tab) => (
                <div
                  key={tab}
                  hidden={active !== tab}
                  role="tabpanel"
                  id={`panel-${tab}`}
                  aria-labelledby={`tab-${tab}`}
                  tabIndex={0}
                >
                  {panels[tab]}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

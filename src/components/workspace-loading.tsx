export function WorkspaceLoading() {
  return (
    <div className="flex min-h-dvh bg-surface text-body-md text-on-surface">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-5 border-r border-outline-variant bg-white p-4 lg:flex">
        <div className="flex items-center gap-2 p-1">
          <div className="size-10 shrink-0 animate-pulse rounded-full bg-secondary-container/70" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="h-5 w-32 animate-pulse rounded-md bg-surface-container-high" />
            <div className="h-3.5 w-24 animate-pulse rounded-md bg-surface-container" />
          </div>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 10 }).map((_, index) => (
            <div
              key={index}
              className="h-9 w-full animate-pulse rounded-lg bg-surface-container-low"
            />
          ))}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-[69px] items-center justify-between border-b border-outline-variant bg-white px-5 shadow-sm sm:px-6">
          <div className="h-7 w-40 animate-pulse rounded-md bg-surface-container-high" />
          <div className="flex items-center gap-3">
            <div className="h-9 w-24 animate-pulse rounded-xl bg-surface-container-low" />
            <div className="size-9 animate-pulse rounded-full bg-secondary-container/70" />
          </div>
        </header>
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading workspace"
          className="mx-auto flex w-full max-w-[1088px] flex-col gap-5 p-5 sm:p-8"
        >
          <div className="h-28 w-full animate-pulse rounded-2xl bg-primary-container/15" />
          <div className="space-y-3">
            <div className="h-20 w-full animate-pulse rounded-2xl border border-outline-variant/60 bg-white" />
            <div className="h-20 w-full animate-pulse rounded-2xl border border-outline-variant/60 bg-white" />
            <div className="h-20 w-full animate-pulse rounded-2xl border border-outline-variant/60 bg-white" />
          </div>
        </div>
      </div>
    </div>
  );
}

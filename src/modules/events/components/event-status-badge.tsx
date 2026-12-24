import type { EventStatus } from '@/modules/events/event.types';

const styles: Record<EventStatus, { label: string; className: string }> = {
  SCHEDULED: {
    label: 'Scheduled',
    className: 'bg-secondary-container/70 text-primary',
  },
  IN_PROGRESS: {
    label: 'In progress',
    className: 'bg-tertiary-fixed text-on-tertiary-fixed',
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-surface-container-high text-on-surface-variant',
  },
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const { label, className } = styles[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-label-sm ${className}`}
    >
      {label}
    </span>
  );
}

const alerts = {
  'invalid-credentials': {
    icon: 'error',
    message: 'The email or password you entered is incorrect.',
  },
  unverified: {
    icon: 'mark_email_unread',
    message: 'Your email is unverified. Sign up again to request a new code.',
    action: 'Return to sign-up',
  },
  network: {
    icon: 'wifi_off',
    title: 'Connection interrupted',
    message: 'Something went wrong. Please try again.',
    action: 'Try again',
  },
  'rate-limited': {
    icon: 'hourglass_top',
    title: 'Rate limit reached',
    message: 'Too many attempts. Please wait before trying again.',
  },
};

export type AuthAlertState = keyof typeof alerts;

export function AuthAlert({ state, onAction }: { state: AuthAlertState; onAction: () => void }) {
  const alert = alerts[state];
  const warning = state === 'unverified' || state === 'rate-limited';
  return (
    <div
      role={state === 'unverified' ? 'status' : 'alert'}
      className={`mb-4 flex gap-2.5 rounded-xl border p-3.5 text-body-sm ${
        warning
          ? 'border-tertiary-fixed-dim bg-tertiary-fixed/45 text-on-tertiary-fixed-variant'
          : 'border-error/25 bg-error-container/50 text-on-error-container'
      }`}
    >
      <span aria-hidden="true" className="symbol mt-0.5 text-[18px]">
        {alert.icon}
      </span>
      <div>
        {'title' in alert && <p className="text-label-lg">{alert.title}</p>}
        <p>{alert.message}</p>
        {'action' in alert && (
          <button
            type="button"
            className="mt-1 cursor-pointer font-semibold underline underline-offset-2"
            onClick={onAction}
          >
            {alert.action}
          </button>
        )}
      </div>
    </div>
  );
}

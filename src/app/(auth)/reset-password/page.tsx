import type { Metadata } from 'next';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { ResetPasswordForm } from '@/modules/auth/components/reset-password-form';

export const metadata: Metadata = {
  title: 'Choose a new password — Make My Marriage',
};

export default function ResetPasswordPage() {
  return (
    <AuthShell mode="login">
      <h1 className="font-display text-display-lg-mobile sm:text-headline-lg">
        Choose a new password
      </h1>
      <p className="mt-2 mb-7 text-body-lg text-on-surface-variant sm:max-lg:mb-8">
        Pick a strong password of at least 8 characters. For your security, you’ll be signed out on
        other devices.
      </p>
      <ResetPasswordForm />
    </AuthShell>
  );
}

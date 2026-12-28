import type { Metadata } from 'next';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { ForgotPasswordForm } from '@/modules/auth/components/forgot-password-form';

export const metadata: Metadata = {
  title: 'Reset your password — Make My Marriage',
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell mode="login">
      <h1 className="font-display text-display-lg-mobile sm:text-headline-lg">
        Reset your password
      </h1>
      <p className="mt-2 mb-7 text-body-lg text-on-surface-variant sm:max-lg:mb-8">
        Enter the email address for your planning account and we’ll send you a secure reset link.
      </p>
      <ForgotPasswordForm />
    </AuthShell>
  );
}

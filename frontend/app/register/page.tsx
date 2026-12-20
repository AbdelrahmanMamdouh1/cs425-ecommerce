// Shared (owner Abdelrahman).
// Rendering: SSG — because the page is the same for every visitor (just the form), so it is built once as static
// HTML; the form itself is a client component (AuthForm) that posts to /auth/register from the browser.
import AuthForm from '@/components/shared/AuthForm';

export const dynamic = 'force-static';
export const metadata = { title: 'Create account' };

export default function RegisterPage() {
  return <AuthForm mode="register" />;
}

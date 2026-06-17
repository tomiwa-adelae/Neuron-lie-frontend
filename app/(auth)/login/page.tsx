import { LoginForm } from './_components/login-form';

interface LoginPageProps {
  searchParams: Promise<{ from?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { from } = await searchParams;
  const redirectAfterLogin = from?.startsWith('/') ? from : undefined;
  return <LoginForm redirectAfterLogin={redirectAfterLogin} />;
}

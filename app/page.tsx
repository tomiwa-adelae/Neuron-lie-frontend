'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { dashboardRouteForRole } from '@/lib/types';

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.replace(dashboardRouteForRole(user.role));
    }
  }, [user, loading, router]);

  return (
    <div className="flex min-h-svh items-center justify-center">
      <div className="text-sm text-muted-foreground">Loading…</div>
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar, type AdminUserInfo } from './Sidebar';

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isPublicPage = pathname === '/login' || pathname.startsWith('/pay');
  const [admin, setAdmin] = useState<AdminUserInfo | null>(null);
  const [checking, setChecking] = useState(!isPublicPage);

  useEffect(() => {
    if (isPublicPage) {
      setChecking(false);
      return;
    }
    let cancelled = false;
    setChecking(true);
    fetch('/api/admin/auth/me')
      .then(async res => {
        if (cancelled) return;
        if (!res.ok) {
          setAdmin(null);
          router.replace('/login');
          return;
        }
        const json = (await res.json()) as { admin?: AdminUserInfo };
        if (json.admin) {
          setAdmin(json.admin);
        } else {
          router.replace('/login');
        }
      })
      .catch(() => {
        if (!cancelled) router.replace('/login');
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isPublicPage, pathname, router]);

  if (isPublicPage) {
    return <>{children}</>;
  }

  if (checking || !admin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        正在验证管理员身份…
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar admin={admin} />
      <main className="min-w-0 flex-1 overflow-y-auto p-6 lg:p-8">{children}</main>
    </div>
  );
}

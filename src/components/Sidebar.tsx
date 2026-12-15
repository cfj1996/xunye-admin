'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Coins, Cpu, LayoutDashboard, LogOut, Settings, ShoppingBag, Users } from 'lucide-react';

export interface AdminUserInfo {
  id: string;
  username: string | null;
  email: string;
  nickname: string;
}

const NAV = [
  { href: '/', label: '数据概览', icon: LayoutDashboard },
  { href: '/users', label: '用户管理', icon: Users },
  { href: '/credits', label: '积分管理', icon: Coins },
  { href: '/orders', label: '订单与套餐', icon: ShoppingBag },
  { href: '/models', label: '模型管理', icon: Cpu },
  { href: '/settings', label: '系统设置', icon: Settings },
];

export function Sidebar({ admin }: { admin: AdminUserInfo }) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  };

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4">
        <div className="flex size-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
          循
        </div>
        <div>
          <div className="text-sm font-semibold text-slate-900">循页管理后台</div>
          <div className="text-xs text-slate-500">Xunye Flow Admin</div>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-1 p-3">
        {NAV.map(item => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}>
              <Icon className="size-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-800">{admin.nickname}</div>
            <div className="truncate text-[11px] text-slate-500">{admin.username || admin.email}</div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            title="退出登录"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900">
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

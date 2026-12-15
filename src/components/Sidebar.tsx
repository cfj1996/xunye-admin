'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Coins, Cpu, LayoutDashboard, ShoppingBag, Users } from 'lucide-react';

const NAV = [
  { href: '/', label: '数据概览', icon: LayoutDashboard },
  { href: '/users', label: '用户管理', icon: Users },
  { href: '/credits', label: '积分管理', icon: Coins },
  { href: '/orders', label: '订单与套餐', icon: ShoppingBag },
  { href: '/models', label: '模型管理', icon: Cpu },
];

export function Sidebar() {
  const pathname = usePathname();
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
      <div className="border-t border-slate-200 px-4 py-3 text-xs text-slate-400">
        Next.js · Prisma · PostgreSQL
      </div>
    </aside>
  );
}

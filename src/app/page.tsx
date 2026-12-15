'use client';

import { useEffect, useState } from 'react';
import { Coins, Cpu, ShoppingBag, Users } from 'lucide-react';
import { formatCny } from '@/lib/format';

interface Stats {
  totalUsers: number;
  activeUsers: number;
  totalRevenueCents: number;
  paidOrderCount: number;
  pendingOrders: number;
  consumedToday: number;
  enabledModels: number;
  rules: Array<{ action: string; name: string; cost: number; enabled: boolean }>;
  recentOrders: Array<{
    id: string;
    orderNo: string;
    credits: number;
    amountCents: number;
    status: string;
    createdAt: string;
    user: { nickname: string; email: string };
    package: { name: string };
  }>;
  recentLedgers: Array<{
    id: string;
    type: string;
    amount: number;
    balanceAfter: number;
    remark: string;
    createdAt: string;
    user: { nickname: string };
  }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<Stats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/admin/stats')
      .then(async res => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || '加载失败');
        setData(json);
      })
      .catch(err => setError(err instanceof Error ? err.message : '加载失败'));
  }, []);

  if (error) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        <p className="font-semibold">未能读取数据库统计</p>
        <p className="mt-1">{error}</p>
        <p className="mt-2 text-xs text-amber-700">
          请先启动 PostgreSQL（例如运行 <code>docker compose up -d</code>），然后执行 <code>pnpm db:push && pnpm db:seed</code>。
        </p>
      </div>
    );
  }

  if (!data) {
    return <div className="text-sm text-slate-500">正在加载数据概览…</div>;
  }

  const cards = [
    { label: '用户总数', value: String(data.totalUsers), sub: `活跃 ${data.activeUsers} 人`, icon: Users },
    {
      label: '累计充值收入',
      value: formatCny(data.totalRevenueCents),
      sub: `已支付 ${data.paidOrderCount} 单 · 待支付 ${data.pendingOrders} 单`,
      icon: ShoppingBag,
    },
    { label: '今日消耗积分', value: String(data.consumedToday), sub: '全站实时统计', icon: Coins },
    { label: '已启用模型', value: String(data.enabledModels), sub: '可供扩展调用', icon: Cpu },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">数据概览</h1>
        <p className="mt-1 text-sm text-slate-500">循页积分商业化运营核心指标</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(c => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-sm text-slate-500">
                <span>{c.label}</span>
                <Icon className="size-4 text-blue-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">{c.value}</div>
              <div className="mt-1 text-xs text-slate-500">{c.sub}</div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">最近订单</h2>
          <div className="mt-3 divide-y divide-slate-100 text-sm">
            {data.recentOrders.length === 0 ? (
              <p className="py-4 text-slate-400">暂无订单</p>
            ) : (
              data.recentOrders.map(o => (
                <div key={o.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-medium text-slate-900">
                      {o.user.nickname} · {o.package.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {o.orderNo} · +{o.credits} 积分
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold text-slate-900">{formatCny(o.amountCents)}</div>
                    <div className="text-xs text-slate-500">{o.status}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">最新积分流水</h2>
          <div className="mt-3 divide-y divide-slate-100 text-sm">
            {data.recentLedgers.length === 0 ? (
              <p className="py-4 text-slate-400">暂无流水</p>
            ) : (
              data.recentLedgers.map(l => (
                <div key={l.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-medium text-slate-900">{l.user.nickname}</div>
                    <div className="text-xs text-slate-500">{l.remark}</div>
                  </div>
                  <div className="text-right">
                    <div className={`font-semibold ${l.amount >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {l.amount >= 0 ? `+${l.amount}` : l.amount}
                    </div>
                    <div className="text-xs text-slate-500">余额 {l.balanceAfter}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatCny } from '@/lib/format';

interface OrderRow {
  id: string;
  orderNo: string;
  credits: number;
  amountCents: number;
  paymentMethod: string;
  externalTradeNo?: string;
  status: 'PENDING' | 'PAID' | 'CANCELLED' | 'REFUNDED';
  createdAt: string;
  user: { nickname: string; email: string };
  package: { name: string };
}

interface PackageRow {
  id: string;
  name: string;
  credits: number;
  bonusCredits: number;
  priceCents: number;
  badge: string;
  creemProductId?: string;
  enabled: boolean;
}

const PAYMENT_LABEL: Record<string, string> = {
  WECHAT: '微信扫码',
  ALIPAY: '支付宝',
  CREEM: 'Creem 海外',
  STRIPE: 'Stripe',
  MANUAL: '手动入账',
};

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-700',
  PAID: 'bg-emerald-50 text-emerald-700',
  CANCELLED: 'bg-slate-100 text-slate-600',
  REFUNDED: 'bg-rose-50 text-rose-700',
};

const STATUS_LABEL: Record<string, string> = {
  PENDING: '待支付',
  PAID: '已支付',
  CANCELLED: '已取消',
  REFUNDED: '已退款',
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [packages, setPackages] = useState<PackageRow[]>([]);
  const [pkgName, setPkgName] = useState('');
  const [pkgCredits, setPkgCredits] = useState('500');
  const [pkgBonus, setPkgBonus] = useState('50');
  const [pkgPriceYuan, setPkgPriceYuan] = useState('19.9');
  const [pkgBadge, setPkgBadge] = useState('');
  const [pkgCreemId, setPkgCreemId] = useState('');

  const load = useCallback(async () => {
    const [oRes, pRes] = await Promise.all([fetch('/api/admin/orders'), fetch('/api/admin/packages')]);
    const [oJson, pJson] = await Promise.all([oRes.json(), pRes.json()]);
    setOrders(oJson.orders ?? []);
    setPackages(pJson.packages ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const updateOrderStatus = async (id: string, status: 'PAID' | 'REFUNDED' | 'CANCELLED') => {
    await fetch(`/api/admin/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    void load();
  };

  const createPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgName.trim()) return;
    await fetch('/api/admin/packages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: pkgName.trim(),
        credits: Number(pkgCredits) || 100,
        bonusCredits: Number(pkgBonus) || 0,
        priceCents: Math.round((Number(pkgPriceYuan) || 9.9) * 100),
        badge: pkgBadge.trim(),
        creemProductId: pkgCreemId.trim(),
      }),
    });
    setPkgName('');
    setPkgBadge('');
    setPkgCreemId('');
    void load();
  };

  const editCreemProductId = async (pkg: PackageRow) => {
    const next = window.prompt(`为「${pkg.name}」设置 Creem Product ID（留空清除）：`, pkg.creemProductId || '');
    if (next === null) return;
    await fetch(`/api/admin/packages/${pkg.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creemProductId: next.trim() }),
    });
    void load();
  };

  const togglePackage = async (pkg: PackageRow) => {
    await fetch(`/api/admin/packages/${pkg.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !pkg.enabled }),
    });
    void load();
  };

  const deletePackage = async (id: string) => {
    if (!window.confirm('确认删除该套餐？已有订单关联的套餐建议改用下架。')) return;
    const res = await fetch(`/api/admin/packages/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      window.alert('删除失败，该套餐可能已被历史订单引用，请改为下架。');
      return;
    }
    void load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">订单与积分套餐</h1>
        <p className="mt-1 text-sm text-slate-500">管理充值订单、手动确认到账/退款以及扩展端展示的积分购买套餐</p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 p-4">
          <h2 className="font-semibold text-slate-900">充值订单</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">订单号</th>
                <th className="px-4 py-3">用户</th>
                <th className="px-4 py-3">套餐 / 积分</th>
                <th className="px-4 py-3">金额</th>
                <th className="px-4 py-3">状态</th>
                <th className="px-4 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    暂无充值订单
                  </td>
                </tr>
              ) : (
                orders.map(order => (
                  <tr key={order.id}>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs">{order.orderNo}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {PAYMENT_LABEL[order.paymentMethod] ?? order.paymentMethod}
                        {order.externalTradeNo ? ` · ${order.externalTradeNo}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{order.user.nickname}</div>
                      <div className="text-xs text-slate-500">{order.user.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div>{order.package.name}</div>
                      <div className="text-xs text-blue-600">+{order.credits} 积分</div>
                    </td>
                    <td className="px-4 py-3 font-semibold">{formatCny(order.amountCents)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[order.status]}`}>
                        {STATUS_LABEL[order.status] ?? order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        {order.status === 'PENDING' ? (
                          <button
                            type="button"
                            onClick={() => void updateOrderStatus(order.id, 'PAID')}
                            className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700">
                            确认收款并发积分
                          </button>
                        ) : null}
                        {order.status === 'PAID' ? (
                          <button
                            type="button"
                            onClick={() => void updateOrderStatus(order.id, 'REFUNDED')}
                            className="rounded-md border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50">
                            退款
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="font-semibold text-slate-900">积分购买套餐管理</h2>
        <form onSubmit={createPackage} className="flex flex-wrap items-end gap-3">
          <div className="min-w-44 flex-1">
            <label className="block text-xs text-slate-600">套餐名称</label>
            <input
              required
              value={pkgName}
              onChange={e => setPkgName(e.target.value)}
              placeholder="例如：月度超值包"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="w-28">
            <label className="block text-xs text-slate-600">基础积分</label>
            <input
              type="number"
              min={1}
              value={pkgCredits}
              onChange={e => setPkgCredits(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="w-28">
            <label className="block text-xs text-slate-600">赠送积分</label>
            <input
              type="number"
              min={0}
              value={pkgBonus}
              onChange={e => setPkgBonus(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="w-28">
            <label className="block text-xs text-slate-600">价格（元）</label>
            <input
              type="number"
              step="0.1"
              min={0.1}
              value={pkgPriceYuan}
              onChange={e => setPkgPriceYuan(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="w-32">
            <label className="block text-xs text-slate-600">角标（可选）</label>
            <input
              value={pkgBadge}
              onChange={e => setPkgBadge(e.target.value)}
              placeholder="例如：热门"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="w-44">
            <label className="block text-xs text-slate-600">Creem 商品 ID（海外可选）</label>
            <input
              value={pkgCreemId}
              onChange={e => setPkgCreemId(e.target.value)}
              placeholder="prod_..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <Plus className="size-4" />
            添加套餐
          </button>
        </form>

        {packages.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-400">暂无套餐，请在上方添加供扩展用户购买的积分套餐</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {packages.map(pkg => (
              <div key={pkg.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{pkg.name}</span>
                  <span className="text-xs text-slate-500">{pkg.enabled ? '上架中' : '已下架'}</span>
                </div>
                <div className="mt-2 text-xl font-bold text-blue-700">{formatCny(pkg.priceCents)}</div>
                <div className="mt-1 text-xs text-slate-600">
                  {pkg.credits} 积分 {pkg.bonusCredits > 0 ? `+ 赠 ${pkg.bonusCredits}` : ''}
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-slate-400">
                  Creem: {pkg.creemProductId || '未绑定'}
                </div>
                <div className="mt-3 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void togglePackage(pkg)}
                    className="flex-1 rounded-lg border border-slate-300 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    {pkg.enabled ? '下架' : '重新上架'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void editCreemProductId(pkg)}
                    className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    Creem ID
                  </button>
                  <button
                    type="button"
                    onClick={() => void deletePackage(pkg.id)}
                    title="删除套餐"
                    className="rounded-lg border border-slate-200 px-2 py-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

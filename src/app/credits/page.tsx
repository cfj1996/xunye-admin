'use client';

import { useCallback, useEffect, useState } from 'react';

interface Rule {
  id: string;
  action: string;
  name: string;
  cost: number;
  description: string;
  enabled: boolean;
}

interface Ledger {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  action: string | null;
  remark: string;
  createdAt: string;
  user: { nickname: string; email: string };
}

const TYPE_LABELS: Record<string, string> = {
  CHECKIN: '每日签到',
  PURCHASE: '积分购买',
  CONSUME: '功能消耗',
  ADMIN_ADJUST: '后台调整',
  REFUND: '订单退款',
};

export default function CreditsPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [filterType, setFilterType] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const load = useCallback(async (type = '') => {
    const res = await fetch(`/api/admin/credits${type ? `?type=${type}` : ''}`);
    const json = await res.json();
    setRules(json.rules ?? []);
    setLedgers(json.ledgers ?? []);
  }, []);

  useEffect(() => {
    void load(filterType);
  }, [filterType, load]);

  const saveRule = async (rule: Rule) => {
    const res = await fetch('/api/admin/credits', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: rule.action, cost: rule.cost, enabled: rule.enabled }),
    });
    if (res.ok) {
      setSavedMsg(`已更新「${rule.name}」积分规则`);
      setTimeout(() => setSavedMsg(''), 2500);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">积分管理</h1>
        <p className="mt-1 text-sm text-slate-500">配置全功能积分消耗标准、每日免费签到赠送额度及全站积分流水</p>
      </div>

      {savedMsg ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {savedMsg}
        </div>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2">
        {rules.map(rule => (
          <div key={rule.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold text-slate-900">{rule.name}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{rule.description}</p>
              </div>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">{rule.action}</span>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <label className="text-xs font-medium text-slate-600">
                {rule.action === 'DAILY_CHECKIN' ? '每日赠送积分' : '单次消耗积分'}
              </label>
              <input
                type="number"
                min={0}
                value={rule.cost}
                onChange={e =>
                  setRules(prev =>
                    prev.map(r => (r.id === rule.id ? { ...r, cost: Math.max(0, Number(e.target.value) || 0) } : r)),
                  )
                }
                className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={() => void saveRule(rule)}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700">
                保存规则
              </button>
            </div>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <h2 className="font-semibold text-slate-900">全站积分流水</h2>
          <select
            value={filterType}
            onChange={e => setFilterType(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm">
            <option value="">全部类型</option>
            {Object.entries(TYPE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">时间</th>
                <th className="px-4 py-3">用户</th>
                <th className="px-4 py-3">类型</th>
                <th className="px-4 py-3">变动</th>
                <th className="px-4 py-3">变动后余额</th>
                <th className="px-4 py-3">说明</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ledgers.map(item => (
                <tr key={item.id}>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{item.user.nickname}</div>
                    <div className="text-xs text-slate-500">{item.user.email}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">{TYPE_LABELS[item.type] ?? item.type}</td>
                  <td
                    className={`px-4 py-3 font-semibold ${item.amount >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {item.amount >= 0 ? `+${item.amount}` : item.amount}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700">{item.balanceAfter}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{item.remark}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

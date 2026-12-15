'use client';

import { useCallback, useEffect, useState } from 'react';
import { Coins, Cpu, ListFilter, Search, Users, X } from 'lucide-react';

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
  modelConfigId: string | null;
  modelName: string | null;
  modelId: string | null;
  provider: string | null;
  remark: string;
  createdAt: string;
  user: { id: string; nickname: string; email: string; username: string | null };
}

interface ModelUsageSummary {
  key: string;
  modelConfigId: string | null;
  modelName: string;
  modelId: string;
  provider: string;
  callCount: number;
  totalCredits: number;
  lastUsedAt: string | null;
}

interface UserUsageSummary {
  userId: string;
  nickname: string;
  email: string;
  username: string | null;
  role: string;
  status: string;
  currentCredits: number;
  totalConsumed: number;
  consumeCount: number;
  totalEarned: number;
  ledgerCount: number;
  lastActivityAt: string | null;
}

interface ModelOption {
  id: string;
  name: string;
  modelId: string;
  provider: string;
}

interface UserOption {
  id: string;
  nickname: string;
  email: string;
}

type ActiveTab = 'all' | 'models' | 'users';

const TYPE_LABELS: Record<string, string> = {
  CHECKIN: '每日签到',
  PURCHASE: '积分购买',
  CONSUME: '功能消耗',
  ADMIN_ADJUST: '后台调整',
  REFUND: '订单退款',
};

const TYPE_BADGE: Record<string, string> = {
  CHECKIN: 'bg-sky-50 text-sky-700',
  PURCHASE: 'bg-emerald-50 text-emerald-700',
  CONSUME: 'bg-amber-50 text-amber-800',
  ADMIN_ADJUST: 'bg-violet-50 text-violet-700',
  REFUND: 'bg-rose-50 text-rose-700',
};

export default function CreditsPage() {
  const [tab, setTab] = useState<ActiveTab>('all');
  const [rules, setRules] = useState<Rule[]>([]);
  const [ledgers, setLedgers] = useState<Ledger[]>([]);
  const [modelSummary, setModelSummary] = useState<ModelUsageSummary[]>([]);
  const [userSummary, setUserSummary] = useState<UserUsageSummary[]>([]);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);

  const [filterType, setFilterType] = useState('');
  const [filterUserId, setFilterUserId] = useState('');
  const [filterModelConfigId, setFilterModelConfigId] = useState('');
  const [filterModelId, setFilterModelId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [savedMsg, setSavedMsg] = useState('');
  const [rulesOpen, setRulesOpen] = useState(true);

  // Read initial tab / filter params from URL (?tab=models&modelConfigId=... or ?tab=users&userId=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tParam = params.get('tab');
    if (tParam === 'models' || tParam === 'users' || tParam === 'all') setTab(tParam);
    const uid = params.get('userId');
    if (uid) setFilterUserId(uid);
    const mcid = params.get('modelConfigId');
    if (mcid) setFilterModelConfigId(mcid);
    const mid = params.get('modelId');
    if (mid) setFilterModelId(mid);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filterType) qs.set('type', filterType);
      if (filterUserId) qs.set('userId', filterUserId);
      if (filterModelConfigId) qs.set('modelConfigId', filterModelConfigId);
      if (filterModelId) qs.set('modelId', filterModelId);
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());
      if (tab === 'models') {
        qs.set('onlyModel', '1');
        if (!filterType) qs.set('type', 'CONSUME');
      }

      const res = await fetch(`/api/admin/credits${qs.toString() ? `?${qs.toString()}` : ''}`);
      const json = await res.json();
      setRules(json.rules ?? []);
      setLedgers(json.ledgers ?? []);
      setModelSummary(json.modelSummary ?? []);
      setUserSummary(json.userSummary ?? []);
      setModels(json.models ?? []);
      setUsers(json.users ?? []);
    } finally {
      setLoading(false);
    }
  }, [filterModelConfigId, filterModelId, filterType, filterUserId, searchQuery, tab]);

  useEffect(() => {
    void load();
  }, [load]);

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

  const clearFilters = () => {
    setFilterType('');
    setFilterUserId('');
    setFilterModelConfigId('');
    setFilterModelId('');
    setSearchQuery('');
  };

  const hasFilters = Boolean(filterType || filterUserId || filterModelConfigId || filterModelId || searchQuery.trim());
  const selectedUserInfo = userSummary.find(u => u.userId === filterUserId);
  const selectedModelInfo = modelSummary.find(
    m =>
      (filterModelConfigId && m.modelConfigId === filterModelConfigId) ||
      (filterModelId && m.modelId === filterModelId),
  );

  const totalModelCalls = modelSummary.reduce((sum, m) => sum + m.callCount, 0);
  const totalModelCredits = modelSummary.reduce((sum, m) => sum + m.totalCredits, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">积分管理与使用流水</h1>
          <p className="mt-1 text-sm text-slate-500">
            配置积分消耗规则，并按全站、模型维度、账号维度追踪每一笔积分使用流水
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRulesOpen(v => !v)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
          {rulesOpen ? '收起积分规则' : '展开积分规则'}
        </button>
      </div>

      {savedMsg ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {savedMsg}
        </div>
      ) : null}

      {rulesOpen ? (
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
      ) : null}

      {/* 3-Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('all')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
            tab === 'all' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}>
          <Coins className="size-4" />
          全站积分流水
        </button>
        <button
          type="button"
          onClick={() => setTab('models')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
            tab === 'models' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}>
          <Cpu className="size-4" />
          模型积分使用流水
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] ${
              tab === 'models' ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
            }`}>
            {totalModelCredits} 积分
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab('users')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
            tab === 'users' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}>
          <Users className="size-4" />
          账号积分使用流水
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] ${
              tab === 'users' ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
            }`}>
            {userSummary.length} 人
          </span>
        </button>
      </div>

      {/* Model Usage Summary Panel */}
      {tab === 'models' ? (
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="font-semibold text-slate-900">各模型积分消耗统计</h2>
              <p className="text-xs text-slate-500">
                累计模型调用 {totalModelCalls} 次 · 共消耗 {totalModelCredits} 积分（点击某一行筛选该模型流水）
              </p>
            </div>
            {selectedModelInfo ? (
              <button
                type="button"
                onClick={() => {
                  setFilterModelConfigId('');
                  setFilterModelId('');
                }}
                className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">
                当前筛选：{selectedModelInfo.modelName}
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">模型名称</th>
                  <th className="px-4 py-3">服务商 / Model ID</th>
                  <th className="px-4 py-3">调用次数</th>
                  <th className="px-4 py-3">累计消耗积分</th>
                  <th className="px-4 py-3">最近使用时间</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {modelSummary.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                      暂无模型配置或模型调用消耗记录
                    </td>
                  </tr>
                ) : (
                  modelSummary.map(item => {
                    const selected =
                      (item.modelConfigId && filterModelConfigId === item.modelConfigId) ||
                      (!item.modelConfigId && item.modelId !== '-' && filterModelId === item.modelId);
                    return (
                      <tr
                        key={item.key}
                        onClick={() => {
                          if (selected) {
                            setFilterModelConfigId('');
                            setFilterModelId('');
                          } else if (item.modelConfigId) {
                            setFilterModelConfigId(item.modelConfigId);
                            setFilterModelId('');
                          } else if (item.modelId !== '-') {
                            setFilterModelConfigId('');
                            setFilterModelId(item.modelId);
                          }
                        }}
                        className={`cursor-pointer transition-colors ${
                          selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}>
                        <td className="px-4 py-3 font-medium text-slate-900">{item.modelName}</td>
                        <td className="px-4 py-3">
                          <span className="text-xs text-slate-600">{item.provider}</span>
                          <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                            {item.modelId}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium tabular-nums text-slate-700">{item.callCount} 次</td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-rose-600">
                          {item.totalCredits > 0 ? `-${item.totalCredits}` : '0'} 积分
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {item.lastUsedAt ? new Date(item.lastUsedAt).toLocaleString() : '尚未使用'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                            {selected ? '取消筛选' : '查看流水'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Account Usage Summary Panel */}
      {tab === 'users' ? (
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="font-semibold text-slate-900">各账号积分使用统计</h2>
              <p className="text-xs text-slate-500">点击任意账号行，立即在下方查看该账号的全部积分消耗与充值流水</p>
            </div>
            {selectedUserInfo ? (
              <button
                type="button"
                onClick={() => setFilterUserId('')}
                className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">
                当前账号：{selectedUserInfo.nickname} ({selectedUserInfo.email})
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">账号</th>
                  <th className="px-4 py-3">当前余额</th>
                  <th className="px-4 py-3">累计消耗</th>
                  <th className="px-4 py-3">累计获得/充值</th>
                  <th className="px-4 py-3">流水条数</th>
                  <th className="px-4 py-3">最近活动</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {userSummary.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                      暂无账号数据
                    </td>
                  </tr>
                ) : (
                  userSummary.map(u => {
                    const selected = filterUserId === u.userId;
                    return (
                      <tr
                        key={u.userId}
                        onClick={() => setFilterUserId(selected ? '' : u.userId)}
                        className={`cursor-pointer transition-colors ${
                          selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{u.nickname}</div>
                          <div className="text-xs text-slate-500">{u.username || u.email}</div>
                        </td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-blue-700">{u.currentCredits}</td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-rose-600">
                          {u.totalConsumed > 0 ? `-${u.totalConsumed}` : '0'}{' '}
                          <span className="text-xs font-normal text-slate-400">({u.consumeCount}次)</span>
                        </td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-emerald-600">+{u.totalEarned}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{u.ledgerCount} 条</td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {u.lastActivityAt ? new Date(u.lastActivityAt).toLocaleString() : '暂无记录'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                            {selected ? '取消筛选' : '查看流水'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Ledger Detail Table */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="flex items-center gap-2">
            <ListFilter className="size-4 text-slate-400" />
            <h2 className="font-semibold text-slate-900">
              {tab === 'models'
                ? '模型积分消耗流水明细'
                : tab === 'users'
                  ? selectedUserInfo
                    ? `账号流水 · ${selectedUserInfo.nickname}`
                    : '账号积分使用流水明细'
                  : '全站积分流水明细'}
            </h2>
            <span className="text-xs text-slate-400">({ledgers.length} 条)</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 size-3.5 text-slate-400" />
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="搜账号、模型、备注…"
                className="w-44 rounded-lg border border-slate-300 py-1.5 pl-8 pr-2.5 text-xs"
              />
            </div>

            <select
              value={filterUserId}
              onChange={e => setFilterUserId(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs">
              <option value="">全部账号</option>
              {users.map(u => (
                <option key={u.id} value={u.id}>
                  {u.nickname} ({u.email})
                </option>
              ))}
            </select>

            <select
              value={filterModelConfigId}
              onChange={e => {
                setFilterModelConfigId(e.target.value);
                setFilterModelId('');
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs">
              <option value="">全部模型</option>
              {models.map(m => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.modelId})
                </option>
              ))}
            </select>

            {tab !== 'models' ? (
              <select
                value={filterType}
                onChange={e => setFilterType(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs">
                <option value="">全部类型</option>
                {Object.entries(TYPE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            ) : null}

            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100">
                重置筛选
              </button>
            ) : null}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">时间</th>
                <th className="px-4 py-3">账号</th>
                <th className="px-4 py-3">使用模型</th>
                <th className="px-4 py-3">类型</th>
                <th className="px-4 py-3">变动积分</th>
                <th className="px-4 py-3">变动后余额</th>
                <th className="px-4 py-3">说明</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    加载中…
                  </td>
                </tr>
              ) : ledgers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    暂无符合条件的积分流水记录
                  </td>
                </tr>
              ) : (
                ledgers.map(item => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {new Date(item.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          setTab('users');
                          setFilterUserId(item.user.id);
                        }}
                        className="text-left hover:underline">
                        <div className="font-medium text-slate-900">{item.user.nickname}</div>
                        <div className="text-xs text-slate-500">{item.user.username || item.user.email}</div>
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      {item.modelName || item.modelId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setTab('models');
                            if (item.modelConfigId) {
                              setFilterModelConfigId(item.modelConfigId);
                              setFilterModelId('');
                            } else if (item.modelId) {
                              setFilterModelConfigId('');
                              setFilterModelId(item.modelId);
                            }
                          }}
                          className="text-left hover:underline">
                          <div className="text-xs font-medium text-slate-800">{item.modelName || item.modelId}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {item.provider ? `${item.provider} · ` : ''}
                            {item.modelId || ''}
                          </div>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          TYPE_BADGE[item.type] ?? 'bg-slate-100 text-slate-600'
                        }`}>
                        {TYPE_LABELS[item.type] ?? item.type}
                      </span>
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 font-semibold tabular-nums ${
                        item.amount >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}>
                      {item.amount >= 0 ? `+${item.amount}` : item.amount}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium tabular-nums text-slate-700">
                      {item.balanceAfter}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{item.remark}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

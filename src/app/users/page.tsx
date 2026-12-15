'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';

interface UserRow {
  id: string;
  email: string;
  nickname: string;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'BANNED';
  credits: number;
  apiToken: string;
  lastCheckInAt: string | null;
  createdAt: string;
  _count: { orders: number; ledgers: number };
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [credits, setCredits] = useState('100');
  const [adjustTarget, setAdjustTarget] = useState<UserRow | null>(null);
  const [delta, setDelta] = useState('100');
  const [remark, setRemark] = useState('');

  const load = useCallback(async (q = '') => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/users?q=${encodeURIComponent(q)}`);
      const json = await res.json();
      setUsers(json.users ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !nickname.trim()) return;
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.trim(),
        nickname: nickname.trim(),
        ...(password.trim().length >= 6 ? { password: password.trim() } : {}),
        credits: Number(credits) || 0,
      }),
    });
    if (res.ok) {
      setEmail('');
      setNickname('');
      setPassword('');
      setCredits('100');
      void load(query);
    }
  };

  const toggleStatus = async (user: UserRow) => {
    const next = user.status === 'ACTIVE' ? 'BANNED' : 'ACTIVE';
    await fetch(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next }),
    });
    void load(query);
  };

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    await fetch(`/api/admin/users/${adjustTarget.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creditDelta: Number(delta) || 0, remark: remark.trim() }),
    });
    setAdjustTarget(null);
    setRemark('');
    void load(query);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">用户管理</h1>
        <p className="mt-1 text-sm text-slate-500">管理循页扩展用户、账号状态、扩展连接 Token 及手动增减积分</p>
      </div>

      <form
        onSubmit={createUser}
        className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="min-w-48 flex-1">
          <label className="block text-xs font-medium text-slate-600">用户邮箱</label>
          <input
            type="email"
            required
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="user@example.com"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div className="min-w-40 flex-1">
          <label className="block text-xs font-medium text-slate-600">昵称</label>
          <input
            required
            value={nickname}
            onChange={e => setNickname(e.target.value)}
            placeholder="输入昵称"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div className="min-w-36 flex-1">
          <label className="block text-xs font-medium text-slate-600">登录密码（可选）</label>
          <input
            type="password"
            minLength={6}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="至少 6 位"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div className="w-28">
          <label className="block text-xs font-medium text-slate-600">初始积分</label>
          <input
            type="number"
            min={0}
            value={credits}
            onChange={e => setCredits(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
          <Plus className="size-4" />
          新建用户
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 p-4">
          <div className="relative w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
            <input
              value={query}
              onChange={e => {
                setQuery(e.target.value);
                void load(e.target.value);
              }}
              placeholder="搜索邮箱或昵称…"
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm"
            />
          </div>
          <span className="text-xs text-slate-500">共 {users.length} 位用户</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">用户</th>
                <th className="px-4 py-3">当前积分</th>
                <th className="px-4 py-3">扩展 Token</th>
                <th className="px-4 py-3">状态</th>
                <th className="px-4 py-3">订单/流水</th>
                <th className="px-4 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    加载中…
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    暂无用户
                  </td>
                </tr>
              ) : (
                users.map(user => (
                  <tr key={user.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{user.nickname}</div>
                      <div className="text-xs text-slate-500">{user.email}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-blue-700">{user.credits}</td>
                    <td className="px-4 py-3">
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                        {user.apiToken}
                      </code>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          user.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}>
                        {user.status === 'ACTIVE' ? '正常' : '已禁用'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {user._count.orders} 单 / {user._count.ledgers} 条
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <Link
                          href={`/credits?tab=users&userId=${encodeURIComponent(user.id)}`}
                          className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">
                          积分流水
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustTarget(user);
                            setDelta('100');
                          }}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100">
                          调整积分
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleStatus(user)}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100">
                          {user.status === 'ACTIVE' ? '禁用' : '启用'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {adjustTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={submitAdjust} className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold">调整积分 · {adjustTarget.nickname}</h2>
            <p className="text-xs text-slate-500">当前余额：{adjustTarget.credits} 积分（正数为赠送，负数为扣除）</p>
            <div>
              <label className="block text-xs font-medium text-slate-600">变动积分</label>
              <input
                type="number"
                required
                value={delta}
                onChange={e => setDelta(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">备注说明</label>
              <input
                value={remark}
                onChange={e => setRemark(e.target.value)}
                placeholder="例如：内测活动赠送"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">
                取消
              </button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
                确认调整
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

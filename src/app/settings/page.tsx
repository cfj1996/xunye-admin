'use client';

import { useEffect, useState } from 'react';

export default function SettingsPage() {
  const [googleClientId, setGoogleClientId] = useState('');
  const [allowInstantPayment, setAllowInstantPayment] = useState(true);
  const [registerBonusCredits, setRegisterBonusCredits] = useState('100');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwNotice, setPwNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetch('/api/admin/settings')
      .then(r => r.json())
      .then(json => {
        if (json.settings) {
          setGoogleClientId(json.settings.googleClientId ?? '');
          setAllowInstantPayment(Boolean(json.settings.allowInstantPayment));
          setRegisterBonusCredits(String(json.settings.registerBonusCredits ?? 100));
        }
      })
      .catch(() => undefined);
  }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          googleClientId: googleClientId.trim(),
          allowInstantPayment,
          registerBonusCredits: Math.max(0, Number(registerBonusCredits) || 0),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || '保存失败');
      setNotice({ tone: 'ok', text: '系统设置已保存，扩展端将实时生效。' });
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSaving(true);
    setPwNotice(null);
    try {
      const res = await fetch('/api/admin/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || '修改失败');
      setCurrentPassword('');
      setNewPassword('');
      setPwNotice({ tone: 'ok', text: '管理员密码已更新。' });
    } catch (err) {
      setPwNotice({ tone: 'error', text: err instanceof Error ? err.message : '修改失败' });
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">系统设置</h1>
        <p className="mt-1 text-sm text-slate-500">配置 Google 一键登录、新用户注册赠送、订单确认模式及管理员密码</p>
      </div>

      <form onSubmit={saveSettings} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">客户端对接与登录设置</h2>
        {notice ? (
          <div
            className={`rounded-lg border px-4 py-2.5 text-sm ${
              notice.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}>
            {notice.text}
          </div>
        ) : null}

        <div>
          <label className="block text-xs font-medium text-slate-600">Google OAuth Client ID（用于插件端 Google 一键登录）</label>
          <input
            value={googleClientId}
            onChange={e => setGoogleClientId(e.target.value)}
            placeholder="例如：1234567890-abcdefg.apps.googleusercontent.com"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
          />
          <p className="mt-1 text-xs text-slate-500">
            在 Google Cloud Console 创建 OAuth 2.0 Web Client ID，并将扩展的重定向地址（如{' '}
            <code>https://&lt;extension-id&gt;.chromiumapp.org/google</code>）添加到 Authorized redirect URIs。
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-600">新用户注册赠送积分</label>
            <input
              type="number"
              min={0}
              value={registerBonusCredits}
              onChange={e => setRegisterBonusCredits(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-center gap-3 pt-5">
            <input
              id="instant-pay"
              type="checkbox"
              checked={allowInstantPayment}
              onChange={e => setAllowInstantPayment(e.target.checked)}
              className="size-4 rounded border-slate-300"
            />
            <label htmlFor="instant-pay" className="text-sm text-slate-700">
              允许扩展端下单即时到账（关闭后需管理员在「订单与套餐」手动确认收款）
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {saving ? '保存中…' : '保存设置'}
          </button>
        </div>
      </form>

      <form onSubmit={changePassword} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">修改管理员密码</h2>
        {pwNotice ? (
          <div
            className={`rounded-lg border px-4 py-2.5 text-sm ${
              pwNotice.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}>
            {pwNotice.text}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-600">当前密码</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={e => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">新密码（至少 6 位）</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={pwSaving}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            {pwSaving ? '更新中…' : '更新密码'}
          </button>
        </div>
      </form>
    </div>
  );
}

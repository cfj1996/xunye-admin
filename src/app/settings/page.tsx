'use client';

import { useEffect, useState } from 'react';

interface SafeSettingsResponse {
  googleClientId: string;
  allowInstantPayment: boolean;
  registerBonusCredits: number;
  publicBaseUrl: string;
  alipayEnabled: boolean;
  alipayAppId: string;
  alipaySandbox: boolean;
  hasAlipayPrivateKey: boolean;
  hasAlipayPublicKey: boolean;
  wechatEnabled: boolean;
  wechatAppId: string;
  wechatMchId: string;
  wechatSerialNo: string;
  hasWechatPrivateKey: boolean;
  hasWechatApiV3Key: boolean;
  hasWechatPlatformPublicKey: boolean;
  creemEnabled: boolean;
  hasCreemApiKey: boolean;
  hasCreemWebhookSecret: boolean;
  enabledPaymentMethods: string[];
}

export default function SettingsPage() {
  const [googleClientId, setGoogleClientId] = useState('');
  const [allowInstantPayment, setAllowInstantPayment] = useState(true);
  const [registerBonusCredits, setRegisterBonusCredits] = useState('100');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  // Payment gateway settings
  const [publicBaseUrl, setPublicBaseUrl] = useState('');
  const [enabledMethods, setEnabledMethods] = useState<string[]>([]);

  const [alipayEnabled, setAlipayEnabled] = useState(false);
  const [alipayAppId, setAlipayAppId] = useState('');
  const [alipayPrivateKey, setAlipayPrivateKey] = useState('');
  const [alipayPublicKey, setAlipayPublicKey] = useState('');
  const [alipaySandbox, setAlipaySandbox] = useState(false);
  const [hasAlipayPrivateKey, setHasAlipayPrivateKey] = useState(false);
  const [hasAlipayPublicKey, setHasAlipayPublicKey] = useState(false);

  const [wechatEnabled, setWechatEnabled] = useState(false);
  const [wechatAppId, setWechatAppId] = useState('');
  const [wechatMchId, setWechatMchId] = useState('');
  const [wechatSerialNo, setWechatSerialNo] = useState('');
  const [wechatPrivateKey, setWechatPrivateKey] = useState('');
  const [wechatApiV3Key, setWechatApiV3Key] = useState('');
  const [wechatPlatformPublicKey, setWechatPlatformPublicKey] = useState('');
  const [hasWechatPrivateKey, setHasWechatPrivateKey] = useState(false);
  const [hasWechatApiV3Key, setHasWechatApiV3Key] = useState(false);
  const [hasWechatPlatformPublicKey, setHasWechatPlatformPublicKey] = useState(false);

  const [creemEnabled, setCreemEnabled] = useState(false);
  const [creemApiKey, setCreemApiKey] = useState('');
  const [creemWebhookSecret, setCreemWebhookSecret] = useState('');
  const [hasCreemApiKey, setHasCreemApiKey] = useState(false);
  const [hasCreemWebhookSecret, setHasCreemWebhookSecret] = useState(false);

  const [paySaving, setPaySaving] = useState(false);
  const [payNotice, setPayNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwNotice, setPwNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const hydrate = (s: SafeSettingsResponse) => {
    setGoogleClientId(s.googleClientId ?? '');
    setAllowInstantPayment(Boolean(s.allowInstantPayment));
    setRegisterBonusCredits(String(s.registerBonusCredits ?? 100));
    setPublicBaseUrl(s.publicBaseUrl ?? '');
    setEnabledMethods(Array.isArray(s.enabledPaymentMethods) ? s.enabledPaymentMethods : []);

    setAlipayEnabled(Boolean(s.alipayEnabled));
    setAlipayAppId(s.alipayAppId ?? '');
    setAlipaySandbox(Boolean(s.alipaySandbox));
    setHasAlipayPrivateKey(Boolean(s.hasAlipayPrivateKey));
    setHasAlipayPublicKey(Boolean(s.hasAlipayPublicKey));

    setWechatEnabled(Boolean(s.wechatEnabled));
    setWechatAppId(s.wechatAppId ?? '');
    setWechatMchId(s.wechatMchId ?? '');
    setWechatSerialNo(s.wechatSerialNo ?? '');
    setHasWechatPrivateKey(Boolean(s.hasWechatPrivateKey));
    setHasWechatApiV3Key(Boolean(s.hasWechatApiV3Key));
    setHasWechatPlatformPublicKey(Boolean(s.hasWechatPlatformPublicKey));

    setCreemEnabled(Boolean(s.creemEnabled));
    setHasCreemApiKey(Boolean(s.hasCreemApiKey));
    setHasCreemWebhookSecret(Boolean(s.hasCreemWebhookSecret));
  };

  useEffect(() => {
    fetch('/api/admin/settings')
      .then(r => r.json())
      .then(json => {
        if (json.settings) hydrate(json.settings as SafeSettingsResponse);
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
      const json = (await res.json().catch(() => ({}))) as { settings?: SafeSettingsResponse; error?: string };
      if (!res.ok) throw new Error(json.error || '保存失败');
      if (json.settings) hydrate(json.settings);
      setNotice({ tone: 'ok', text: '系统设置已保存，扩展端将实时生效。' });
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  const savePayments = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaySaving(true);
    setPayNotice(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publicBaseUrl: publicBaseUrl.trim(),
          alipayEnabled,
          alipayAppId: alipayAppId.trim(),
          alipaySandbox,
          ...(alipayPrivateKey.trim() ? { alipayPrivateKey: alipayPrivateKey.trim() } : {}),
          ...(alipayPublicKey.trim() ? { alipayPublicKey: alipayPublicKey.trim() } : {}),

          wechatEnabled,
          wechatAppId: wechatAppId.trim(),
          wechatMchId: wechatMchId.trim(),
          wechatSerialNo: wechatSerialNo.trim(),
          ...(wechatPrivateKey.trim() ? { wechatPrivateKey: wechatPrivateKey.trim() } : {}),
          ...(wechatApiV3Key.trim() ? { wechatApiV3Key: wechatApiV3Key.trim() } : {}),
          ...(wechatPlatformPublicKey.trim() ? { wechatPlatformPublicKey: wechatPlatformPublicKey.trim() } : {}),

          creemEnabled,
          ...(creemApiKey.trim() ? { creemApiKey: creemApiKey.trim() } : {}),
          ...(creemWebhookSecret.trim() ? { creemWebhookSecret: creemWebhookSecret.trim() } : {}),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { settings?: SafeSettingsResponse; error?: string };
      if (!res.ok) throw new Error(json.error || '保存支付配置失败');
      if (json.settings) hydrate(json.settings);
      setAlipayPrivateKey('');
      setAlipayPublicKey('');
      setWechatPrivateKey('');
      setWechatApiV3Key('');
      setWechatPlatformPublicKey('');
      setCreemApiKey('');
      setCreemWebhookSecret('');
      setPayNotice({ tone: 'ok', text: '支付渠道配置已保存，已就绪的渠道将自动在插件端展示。' });
    } catch (err) {
      setPayNotice({ tone: 'error', text: err instanceof Error ? err.message : '保存支付配置失败' });
    } finally {
      setPaySaving(false);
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

  const originPreview = publicBaseUrl.trim().replace(/\/+$/, '') || 'https://你的公网域名';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">系统设置</h1>
        <p className="mt-1 text-sm text-slate-500">配置 Google 一键登录、支付收款渠道、新用户赠送积分及管理员密码</p>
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
              未配置真实支付渠道时允许演示即时到账（上线收款前请关闭此项）
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {saving ? '保存中…' : '保存基础设置'}
          </button>
        </div>
      </form>

      <form onSubmit={savePayments} className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">支付渠道配置（支付宝 / 微信官方直连 / Creem 海外）</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              密钥类字段留空表示保持已保存的值不变；启用且配置完整的渠道会自动在插件购买页亮出。
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {enabledMethods.length === 0 ? (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">当前无已就绪真实渠道</span>
            ) : (
              enabledMethods.map(m => (
                <span key={m} className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-medium text-emerald-700">
                  已启用：{m === 'WECHAT' ? '微信扫码' : m === 'ALIPAY' ? '支付宝' : 'Creem 海外'}
                </span>
              ))
            )}
          </div>
        </div>

        {payNotice ? (
          <div
            className={`rounded-lg border px-4 py-2.5 text-sm ${
              payNotice.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}>
            {payNotice.text}
          </div>
        ) : null}

        <div>
          <label className="block text-xs font-medium text-slate-600">后台公网 HTTPS 域名（用于拼接各渠道异步回调地址）</label>
          <input
            value={publicBaseUrl}
            onChange={e => setPublicBaseUrl(e.target.value)}
            placeholder="例如：https://pay.xunye.app"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
          />
          <div className="mt-2 grid gap-1 rounded-lg bg-slate-50 p-3 font-mono text-[11px] text-slate-600">
            <div>支付宝异步通知：{originPreview}/api/webhooks/alipay</div>
            <div>微信 V3 通知：{originPreview}/api/webhooks/wechat</div>
            <div>Creem Webhook：{originPreview}/api/webhooks/creem</div>
          </div>
        </div>

        {/* Alipay */}
        <div className="space-y-3 rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">1. 支付宝官方直连（电脑网站支付 · 个体户 0.6%）</h3>
              <p className="text-xs text-slate-500">使用 RSA2 签名，支持正式环境与支付宝沙箱联调</p>
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={alipayEnabled}
                onChange={e => setAlipayEnabled(e.target.checked)}
                className="size-4 rounded border-slate-300"
              />
              启用支付宝
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-slate-600">支付宝 AppID</label>
              <input
                value={alipayAppId}
                onChange={e => setAlipayAppId(e.target.value)}
                placeholder="例如：2021004123456789"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div className="flex items-center gap-2 pt-5">
              <input
                id="alipay-sandbox"
                type="checkbox"
                checked={alipaySandbox}
                onChange={e => setAlipaySandbox(e.target.checked)}
                className="size-4 rounded border-slate-300"
              />
              <label htmlFor="alipay-sandbox" className="text-xs text-slate-700">
                使用支付宝沙箱环境（仅开发联调开启）
              </label>
            </div>
            <div>
              <label className="block text-xs text-slate-600">
                应用私钥（PKCS8 RSA2）{hasAlipayPrivateKey ? ' · 已保存（留空不修改）' : ''}
              </label>
              <textarea
                rows={2}
                value={alipayPrivateKey}
                onChange={e => setAlipayPrivateKey(e.target.value)}
                placeholder={hasAlipayPrivateKey ? '已保存，如需更换请粘贴新私钥' : '粘贴 PEM 或裸 Base64 私钥'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600">
                支付宝公钥（非应用公钥）{hasAlipayPublicKey ? ' · 已保存（留空不修改）' : ''}
              </label>
              <textarea
                rows={2}
                value={alipayPublicKey}
                onChange={e => setAlipayPublicKey(e.target.value)}
                placeholder={hasAlipayPublicKey ? '已保存，如需更换请粘贴新公钥' : '粘贴支付宝公钥 PEM 或裸 Base64'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
          </div>
        </div>

        {/* WeChat Pay V3 */}
        <div className="space-y-3 rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">2. 微信支付 V3 官方直连（Native 扫码 · 个体户 0.6%）</h3>
              <p className="text-xs text-slate-500">自动生成本地扫码收银台页，支付后秒级到账</p>
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={wechatEnabled}
                onChange={e => setWechatEnabled(e.target.checked)}
                className="size-4 rounded border-slate-300"
              />
              启用微信支付
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs text-slate-600">绑定 AppID（公众号/小程序）</label>
              <input
                value={wechatAppId}
                onChange={e => setWechatAppId(e.target.value)}
                placeholder="wx..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600">微信商户号（MchID）</label>
              <input
                value={wechatMchId}
                onChange={e => setWechatMchId(e.target.value)}
                placeholder="1600000000"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600">商户 API 证书序列号</label>
              <input
                value={wechatSerialNo}
                onChange={e => setWechatSerialNo(e.target.value)}
                placeholder="40 位十六进制序列号"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs text-slate-600">
                APIv3 密钥（32位）{hasWechatApiV3Key ? ' · 已保存' : ''}
              </label>
              <input
                type="password"
                value={wechatApiV3Key}
                onChange={e => setWechatApiV3Key(e.target.value)}
                placeholder={hasWechatApiV3Key ? '已保存，留空不修改' : '32 位 APIv3 密钥'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600">
                商户私钥 apiclient_key.pem{hasWechatPrivateKey ? ' · 已保存' : ''}
              </label>
              <textarea
                rows={2}
                value={wechatPrivateKey}
                onChange={e => setWechatPrivateKey(e.target.value)}
                placeholder={hasWechatPrivateKey ? '已保存，留空不修改' : '-----BEGIN PRIVATE KEY-----'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600">
                微信支付公钥（可选验签）{hasWechatPlatformPublicKey ? ' · 已保存' : ''}
              </label>
              <textarea
                rows={2}
                value={wechatPlatformPublicKey}
                onChange={e => setWechatPlatformPublicKey(e.target.value)}
                placeholder={hasWechatPlatformPublicKey ? '已保存，留空不修改' : '-----BEGIN PUBLIC KEY-----'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
          </div>
        </div>

        {/* Creem */}
        <div className="space-y-3 rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">3. Creem 海外收款（全球 100+ 国家信用卡 + 支付宝 · 自动代税）</h3>
              <p className="text-xs text-slate-500">
                支持 `creem_test_` 测试密钥自动走沙箱；开启后请到「订单与套餐」为各套餐填上对应的 Creem Product ID
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={creemEnabled}
                onChange={e => setCreemEnabled(e.target.checked)}
                className="size-4 rounded border-slate-300"
              />
              启用 Creem
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-slate-600">
                Creem API Key{hasCreemApiKey ? ' · 已保存（留空不修改）' : ''}
              </label>
              <input
                type="password"
                value={creemApiKey}
                onChange={e => setCreemApiKey(e.target.value)}
                placeholder={hasCreemApiKey ? '已保存，留空不修改' : 'creem_... 或 creem_test_...'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600">
                Creem Webhook Signing Secret{hasCreemWebhookSecret ? ' · 已保存（留空不修改）' : ''}
              </label>
              <input
                type="password"
                value={creemWebhookSecret}
                onChange={e => setCreemWebhookSecret(e.target.value)}
                placeholder={hasCreemWebhookSecret ? '已保存，留空不修改' : 'whsec_...'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={paySaving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {paySaving ? '保存支付配置中…' : '保存支付渠道配置'}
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

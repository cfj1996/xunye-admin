'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';

interface ModelRow {
  id: string;
  name: string;
  provider: string;
  modelId: string;
  baseUrl: string;
  apiKey: string;
  hasApiKey: boolean;
  creditCost: number;
  enabled: boolean;
  isDefault: boolean;
}

const PROVIDERS = [
  { value: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1' },
  { value: 'qwen', label: '通义千问 (Qwen)', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
  { value: 'zhipu', label: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4' },
  { value: 'moonshot', label: 'Kimi (Moonshot)', baseUrl: 'https://api.moonshot.cn/v1' },
  { value: 'openai', label: 'OpenAI', baseUrl: '' },
  { value: 'anthropic', label: 'Anthropic Claude', baseUrl: '' },
  { value: 'gemini', label: 'Google Gemini', baseUrl: '' },
  { value: 'openai-compatible', label: 'OpenAI 兼容接口', baseUrl: '' },
];

export default function ModelsPage() {
  const [models, setModels] = useState<ModelRow[]>([]);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('deepseek');
  const [modelId, setModelId] = useState('');
  const [baseUrl, setBaseUrl] = useState('https://api.deepseek.com/v1');
  const [apiKey, setApiKey] = useState('');
  const [creditCost, setCreditCost] = useState('5');

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/models');
    const json = await res.json();
    setModels(json.models ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !modelId.trim()) return;
    await fetch('/api/admin/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        provider,
        modelId: modelId.trim(),
        baseUrl: baseUrl.trim(),
        apiKey: apiKey.trim(),
        creditCost: Number(creditCost) || 5,
      }),
    });
    setName('');
    setModelId('');
    setApiKey('');
    void load();
  };

  const patchModel = async (id: string, patch: Record<string, unknown>) => {
    await fetch(`/api/admin/models/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    void load();
  };

  const removeModel = async (id: string) => {
    if (!window.confirm('确认删除该模型配置？')) return;
    await fetch(`/api/admin/models/${id}`, { method: 'DELETE' });
    void load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">模型管理</h1>
        <p className="mt-1 text-sm text-slate-500">统一配置平台托管的大模型接口、密钥及每次调用扣除的积分倍率</p>
      </div>

      <form
        onSubmit={createModel}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="block text-xs font-medium text-slate-600">展示名称</label>
          <input
            required
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="例如：DeepSeek V3"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600">服务商</label>
          <select
            value={provider}
            onChange={e => {
              const p = PROVIDERS.find(item => item.value === e.target.value);
              setProvider(e.target.value);
              setBaseUrl(p?.baseUrl ?? '');
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm">
            {PROVIDERS.map(p => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600">模型 ID</label>
          <input
            required
            value={modelId}
            onChange={e => setModelId(e.target.value)}
            placeholder="例如：deepseek-chat"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600">接口地址 Base URL（可选）</label>
          <input
            value={baseUrl}
            onChange={e => setBaseUrl(e.target.value)}
            placeholder="https://api.deepseek.com/v1"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600">服务端 API Key</label>
          <input
            type="password"
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
            placeholder="sk-..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div className="flex items-end gap-2">
          <div className="w-28">
            <label className="block text-xs font-medium text-slate-600">单次扣积分</label>
            <input
              type="number"
              min={0}
              value={creditCost}
              onChange={e => setCreditCost(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <button
            type="submit"
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <Plus className="size-4" />
            添加模型
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3">模型名称</th>
              <th className="px-4 py-3">服务商 / Model ID</th>
              <th className="px-4 py-3">API Key</th>
              <th className="px-4 py-3">单次消耗</th>
              <th className="px-4 py-3">状态</th>
              <th className="px-4 py-3 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {models.map(m => (
              <tr key={m.id}>
                <td className="px-4 py-3">
                  <span className="font-medium text-slate-900">{m.name}</span>
                  {m.isDefault ? (
                    <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-xs font-medium text-blue-700">
                      默认
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <div className="text-xs font-medium text-slate-700">{m.provider}</div>
                  <div className="font-mono text-xs text-slate-500">{m.modelId}</div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500">{m.apiKey}</td>
                <td className="px-4 py-3 font-semibold text-blue-700">{m.creditCost} 积分</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      m.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}>
                    {m.enabled ? '已启用' : '已停用'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    {!m.isDefault ? (
                      <button
                        type="button"
                        onClick={() => void patchModel(m.id, { isDefault: true })}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100">
                        设为默认
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void patchModel(m.id, { enabled: !m.enabled })}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100">
                      {m.enabled ? '停用' : '启用'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeModel(m.id)}
                      className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="删除模型">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

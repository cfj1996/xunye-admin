export interface ProviderPreset {
  id: string;
  label: string;
  shortLabel: string;
  badgeColor: string;
  defaultBaseUrl: string;
  placeholderModel: string;
  description: string;
  keyHint: string;
  apiStyle: 'openai' | 'anthropic' | 'gemini';
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    shortLabel: 'DS',
    badgeColor: 'bg-blue-600 text-white',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    placeholderModel: 'deepseek-chat',
    description: '高性价比国产推理与对话模型（DeepSeek-V3 / R1）',
    keyHint: 'platform.deepseek.com',
    apiStyle: 'openai',
  },
  {
    id: 'qwen',
    label: '通义千问 (Qwen)',
    shortLabel: 'QW',
    badgeColor: 'bg-violet-600 text-white',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    placeholderModel: 'qwen-plus',
    description: '阿里云百炼 OpenAI 兼容接口（Qwen-Plus / Max / Turbo）',
    keyHint: 'bailian.console.aliyun.com',
    apiStyle: 'openai',
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    shortLabel: 'ZP',
    badgeColor: 'bg-indigo-600 text-white',
    defaultBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    placeholderModel: 'glm-4-plus',
    description: '智谱开放平台 GLM 系列大模型',
    keyHint: 'open.bigmodel.cn',
    apiStyle: 'openai',
  },
  {
    id: 'moonshot',
    label: 'Kimi (Moonshot)',
    shortLabel: 'KM',
    badgeColor: 'bg-slate-900 text-white',
    defaultBaseUrl: 'https://api.moonshot.cn/v1',
    placeholderModel: 'moonshot-v1-32k',
    description: '月之暗面长上下文对话模型',
    keyHint: 'platform.moonshot.cn',
    apiStyle: 'openai',
  },
  {
    id: 'siliconflow',
    label: '硅基流动 (SiliconFlow)',
    shortLabel: 'SF',
    badgeColor: 'bg-purple-600 text-white',
    defaultBaseUrl: 'https://api.siliconflow.cn/v1',
    placeholderModel: 'deepseek-ai/DeepSeek-V3',
    description: '聚合 DeepSeek、Qwen 等主流开源模型高速托管',
    keyHint: 'cloud.siliconflow.cn',
    apiStyle: 'openai',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    shortLabel: 'OA',
    badgeColor: 'bg-emerald-600 text-white',
    defaultBaseUrl: 'https://api.openai.com/v1',
    placeholderModel: 'gpt-4o',
    description: 'OpenAI 官方接口或兼容中转地址（GPT-4o / o3 等）',
    keyHint: 'platform.openai.com',
    apiStyle: 'openai',
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    shortLabel: 'CL',
    badgeColor: 'bg-amber-700 text-white',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    placeholderModel: 'claude-sonnet-4-20250514',
    description: 'Claude Sonnet / Opus / Haiku 系列',
    keyHint: 'console.anthropic.com',
    apiStyle: 'anthropic',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'GM',
    badgeColor: 'bg-sky-600 text-white',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    placeholderModel: 'gemini-2.5-flash',
    description: 'Google AI Studio Gemini 系列模型',
    keyHint: 'aistudio.google.com',
    apiStyle: 'gemini',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    shortLabel: 'OR',
    badgeColor: 'bg-cyan-700 text-white',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    placeholderModel: 'anthropic/claude-sonnet-4',
    description: '一个密钥统一聚合全球数百款大模型',
    keyHint: 'openrouter.ai',
    apiStyle: 'openai',
  },
  {
    id: 'xai',
    label: 'xAI Grok',
    shortLabel: 'XA',
    badgeColor: 'bg-zinc-800 text-white',
    defaultBaseUrl: 'https://api.x.ai/v1',
    placeholderModel: 'grok-3',
    description: 'xAI Grok 系列大模型',
    keyHint: 'console.x.ai',
    apiStyle: 'openai',
  },
  {
    id: 'openai-compatible',
    label: '自定义 OpenAI 兼容',
    shortLabel: 'API',
    badgeColor: 'bg-slate-600 text-white',
    defaultBaseUrl: '',
    placeholderModel: 'custom-model-id',
    description: 'One API / New API / vLLM / Ollama / 企业内网等任意兼容接口',
    keyHint: '填写完整 Base URL（通常以 /v1 结尾）',
    apiStyle: 'openai',
  },
];

export const PROVIDER_MAP = new Map(PROVIDER_PRESETS.map(p => [p.id, p]));

export function resolveUpstreamBaseUrl(provider: string, baseUrl?: string | null): string {
  const custom = (baseUrl ?? '').trim().replace(/\/+$/, '');
  if (custom) return custom;
  return (PROVIDER_MAP.get(provider)?.defaultBaseUrl ?? '').replace(/\/+$/, '');
}

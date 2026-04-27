export type ModelPresetProvider = {
  id: string;
  name: string;
  region: 'domestic' | 'global';
  baseUrl: string;
  apiKeyPlaceholder: string;
  models: Array<{
    id: string;
    label: string;
    description: string;
  }>;
};

export const MODEL_PRESET_PROVIDERS: ModelPresetProvider[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    region: 'domestic',
    baseUrl: 'https://api.deepseek.com',
    apiKeyPlaceholder: 'sk-...',
    models: [
      { id: 'deepseek-chat', label: 'deepseek-chat', description: '适合日常网页翻译。' },
      { id: 'deepseek-reasoner', label: 'deepseek-reasoner', description: '推理更强，但通常更慢。' },
    ],
  },
  {
    id: 'minimax',
    name: 'MiniMax',
    region: 'domestic',
    baseUrl: 'https://api.minimaxi.com/v1',
    apiKeyPlaceholder: '输入你的 MiniMax API Key',
    models: [
      { id: 'MiniMax-M2.7', label: 'MiniMax-M2.7', description: '更高质量的最新模型，适合追求翻译效果。' },
      { id: 'MiniMax-M2.7-highspeed', label: 'MiniMax-M2.7-highspeed', description: 'M2.7 极速版，适合更快的网页翻译。' },
      { id: 'MiniMax-M2.5', label: 'MiniMax-M2.5', description: '综合效果更强。' },
      { id: 'MiniMax-M2.5-highspeed', label: 'MiniMax-M2.5-highspeed', description: '更快，适合网页阅读。' },
      { id: 'MiniMax-M2.1', label: 'MiniMax-M2.1', description: '兼顾质量与成本。' },
    ],
  },
  {
    id: 'kimi',
    name: 'Kimi',
    region: 'domestic',
    baseUrl: 'https://api.moonshot.cn/v1',
    apiKeyPlaceholder: '输入你的 Kimi API Key',
    models: [
      { id: 'moonshot-v1-8k', label: 'moonshot-v1-8k', description: '标准版本，速度与成本更均衡。' },
      { id: 'moonshot-v1-32k', label: 'moonshot-v1-32k', description: '适合长文本。' },
      { id: 'moonshot-v1-128k', label: 'moonshot-v1-128k', description: '超长上下文，适合超长网页。' },
    ],
  },
  {
    id: 'qwen',
    name: '通义千问（百炼）',
    region: 'domestic',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKeyPlaceholder: '输入你的百炼 API Key',
    models: [
      {
        id: 'qwen-plus-latest',
        label: 'qwen-plus-latest',
        description: '推荐默认，兼顾质量与稳定性。',
      },
      {
        id: 'qwen3.6-plus',
        label: 'qwen3.6-plus',
        description: '更强通用文本能力，适合复杂网页内容。',
      },
      {
        id: 'qwen-flash',
        label: 'qwen-flash',
        description: '响应更快，适合高频阅读翻译。',
      },
      {
        id: 'qwen-turbo-latest',
        label: 'qwen-turbo-latest',
        description: '低延迟方案，适合追求速度。',
      },
      {
        id: 'qwen-max-latest',
        label: 'qwen-max-latest',
        description: '高质量翻译优先。',
      },
      { id: 'qwen-plus', label: 'qwen-plus', description: '兼容旧配置。' },
      { id: 'qwen-turbo', label: 'qwen-turbo', description: '兼容旧配置。' },
      { id: 'qwen-max', label: 'qwen-max', description: '兼容旧配置。' },
    ],
  },
  {
    id: 'zhipu',
    name: '智谱 GLM',
    region: 'domestic',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    apiKeyPlaceholder: '输入你的智谱 API Key',
    models: [
      { id: 'glm-5.1', label: 'glm-5.1', description: '新一代通用模型，翻译质量稳定。' },
      { id: 'glm-4.7', label: 'glm-4.7', description: '兼顾速度与效果。' },
      { id: 'glm-4.5-air', label: 'glm-4.5-air', description: '更轻量，响应更快。' },
    ],
  },
  {
    id: 'stepfun',
    name: '阶跃星辰 StepFun',
    region: 'domestic',
    baseUrl: 'https://api.stepfun.com/v1',
    apiKeyPlaceholder: '输入你的 StepFun API Key',
    models: [
      { id: 'step-3.5-flash', label: 'step-3.5-flash', description: '推荐默认，速度快且效果稳定。' },
      { id: 'step-3.5-flash-2603', label: 'step-3.5-flash-2603', description: '优化版，适合更快响应。' },
      { id: 'step-1-8k', label: 'step-1-8k', description: '通用模型，兼顾稳定和成本。' },
    ],
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow',
    region: 'domestic',
    baseUrl: 'https://api.siliconflow.cn/v1',
    apiKeyPlaceholder: '输入你的 SiliconFlow API Key',
    models: [
      { id: 'deepseek-ai/DeepSeek-V3', label: 'deepseek-ai/DeepSeek-V3', description: '综合能力强，适合翻译。' },
      { id: 'deepseek-ai/DeepSeek-R1', label: 'deepseek-ai/DeepSeek-R1', description: '推理更强，通常更慢。' },
      { id: 'Qwen/QwQ-32B', label: 'Qwen/QwQ-32B', description: 'Qwen 系列模型，通用文本能力稳定。' },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    region: 'global',
    baseUrl: 'https://api.openai.com/v1',
    apiKeyPlaceholder: 'sk-...',
    models: [
      { id: 'gpt-5-mini', label: 'gpt-5-mini', description: '主推默认，速度和质量更均衡。' },
      { id: 'gpt-5.1', label: 'gpt-5.1', description: '效果更强，适合高质量翻译。' },
      { id: 'gpt-5-nano', label: 'gpt-5-nano', description: '成本更低，适合高频轻量翻译。' },
    ],
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    region: 'global',
    baseUrl: 'https://api.anthropic.com/v1',
    apiKeyPlaceholder: 'sk-ant-...',
    models: [
      { id: 'claude-sonnet-4-6', label: 'claude-sonnet-4-6', description: '速度与质量平衡，推荐默认。' },
      { id: 'claude-opus-4-7', label: 'claude-opus-4-7', description: '更强推理与复杂文本理解。' },
      { id: 'claude-haiku-4-5', label: 'claude-haiku-4-5', description: '更快响应，适合高频翻译。' },
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    region: 'global',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKeyPlaceholder: '输入你的 Gemini API Key',
    models: [
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash', description: '默认推荐，速度与效果均衡。' },
      { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro', description: '复杂内容翻译质量更高。' },
      { id: 'gemini-2.5-flash-lite', label: 'gemini-2.5-flash-lite', description: '更低成本、更高吞吐。' },
    ],
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    region: 'global',
    baseUrl: 'https://api.x.ai/v1',
    apiKeyPlaceholder: '输入你的 xAI API Key',
    models: [
      { id: 'grok-4.20-reasoning', label: 'grok-4.20-reasoning', description: '推理能力更强，适合复杂文本。' },
      { id: 'grok-4', label: 'grok-4', description: '综合能力强，适合通用翻译。' },
      { id: 'grok-3-mini', label: 'grok-3-mini', description: '更快更省，适合轻量翻译。' },
    ],
  },
  {
    id: 'mistral',
    name: 'Mistral',
    region: 'global',
    baseUrl: 'https://api.mistral.ai/v1',
    apiKeyPlaceholder: '输入你的 Mistral API Key',
    models: [
      { id: 'mistral-small-latest', label: 'mistral-small-latest', description: '速度更快，适合网页阅读翻译。' },
      { id: 'mistral-medium-latest', label: 'mistral-medium-latest', description: '兼顾质量与延迟。' },
      { id: 'mistral-large-latest', label: 'mistral-large-latest', description: '高质量翻译首选。' },
    ],
  },
  {
    id: 'groq',
    name: 'Groq',
    region: 'global',
    baseUrl: 'https://api.groq.com/openai/v1',
    apiKeyPlaceholder: 'gsk_...',
    models: [
      { id: 'openai/gpt-oss-20b', label: 'openai/gpt-oss-20b', description: '速度很快，适合轻量翻译。' },
      { id: 'openai/gpt-oss-120b', label: 'openai/gpt-oss-120b', description: '质量更高，适合复杂段落。' },
      { id: 'llama-3.3-70b-versatile', label: 'llama-3.3-70b-versatile', description: '多语言表现稳定。' },
    ],
  },
];

export function getProviderById(providerId: string) {
  return MODEL_PRESET_PROVIDERS.find((provider) => provider.id === providerId);
}

function normalizeUrlForMatch(url: string) {
  const trimmed = url.trim();

  if (!trimmed) {
    return '';
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return trimmed.replace(/\/+$/, '');
  }
}

export function inferProviderIdFromBaseUrl(baseUrl?: string) {
  const normalized = normalizeUrlForMatch(baseUrl ?? '');

  if (!normalized) {
    return undefined;
  }

  const hit = MODEL_PRESET_PROVIDERS.find((provider) =>
    normalized.startsWith(normalizeUrlForMatch(provider.baseUrl)),
  );

  return hit?.id;
}

export function getDefaultProvider() {
  return MODEL_PRESET_PROVIDERS[0];
}

export function isModelConfigured(input: {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}) {
  return Boolean(input.baseUrl?.trim() && input.apiKey?.trim() && input.model?.trim());
}

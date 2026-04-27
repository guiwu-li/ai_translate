import { mapWithConcurrency } from '../background/request-queue';
import { getSelectionTranslationPrompt, getWebpageTranslationPrompt } from '../shared/prompts';
import { getTargetLanguageLabel } from '../shared/target-languages';
import type { ConnectionTestResult, PageBlock, TranslationResult } from '../shared/types';
import type { TranslationEngine } from './types';
import type { AppSettings, CustomEngineSettings } from '../shared/types';

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, '');
}

function buildUrl(baseUrl: string, path: string) {
  return `${normalizeBaseUrl(baseUrl)}${path}`;
}

function getHeaders(apiKey: string) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
}

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
    finish_reason?: string;
  }>;
};

type RequestVariant = {
  label: string;
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
  parseResponse: (response: unknown) => string | undefined;
};

type TranslationMode = 'page' | 'selection';
const PAGE_TRANSLATION_CONCURRENCY = 20;
const PAGE_REQUEST_TIMEOUT_MS = 25000;
const SELECTION_REQUEST_TIMEOUT_MS = 35000;
const CONNECTION_TEST_TIMEOUT_MS = 10000;
const TRANSLATE_MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 260;
const RETRY_JITTER_MS = 220;

function buildMessages(text: string) {
  return [
    {
      role: 'user',
      content: text,
    },
  ];
}

function stripReasoningArtifacts(text: string) {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function parseOpenAIContent(response: ChatCompletionResponse) {
  const content = response.choices?.[0]?.message?.content;

  if (typeof content === 'string') {
    return stripReasoningArtifacts(content) || undefined;
  }

  if (Array.isArray(content)) {
    const text = content
      .filter((item) => item?.type === 'text' && item.text)
      .map((item) => item.text?.trim() ?? '')
      .join('\n')
      .trim();

    return stripReasoningArtifacts(text) || undefined;
  }

  return undefined;
}

function shouldRetryStatus(status: number) {
  return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}

function getRetryDelayMs(attempt: number) {
  const backoff = RETRY_BASE_DELAY_MS * Math.pow(2, Math.max(0, attempt - 1));
  const jitter = Math.floor(Math.random() * RETRY_JITTER_MS);
  return Math.min(backoff + jitter, 2400);
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

function estimateMaxTokens(text: string, mode: TranslationMode) {
  const normalizedLength = text.trim().length;
  const base = mode === 'selection' ? 640 : 520;
  const scaled = Math.ceil(normalizedLength * (mode === 'selection' ? 2.4 : 2.0));
  const upperBound = mode === 'selection' ? 1400 : 1000;

  return Math.min(Math.max(base, scaled), upperBound);
}

function buildPayload(
  config: CustomEngineSettings,
  model: string,
  systemPrompt: string,
  text: string,
  options?: { maxTokens?: number },
) {
  return {
    model,
    temperature: config.temperature ?? 0.2,
    messages: [
      {
        role: 'system',
        content: config.systemPrompt || systemPrompt,
      },
      ...buildMessages(text),
    ],
    ...(options?.maxTokens ? { max_tokens: options.maxTokens } : {}),
  } satisfies Record<string, unknown>;
}

function buildAnthropicPayload(
  config: CustomEngineSettings,
  model: string,
  systemPrompt: string,
  text: string,
  options?: { maxTokens?: number },
) {
  return {
    model,
    system: config.systemPrompt || systemPrompt,
    temperature: config.temperature ?? 0.2,
    max_tokens: options?.maxTokens ?? 256,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text,
          },
        ],
      },
    ],
  } satisfies Record<string, unknown>;
}

type AnthropicMessageResponse = {
  content?: Array<{
    type?: string;
    text?: string;
  }>;
};

const modelResolutionCache = new Map<string, string>();
const QWEN_MODEL_FALLBACKS: Record<string, string[]> = {
  'qwen-plus': ['qwen-plus-latest', 'qwen3.6-plus', 'qwen-flash'],
  'qwen-plus-latest': ['qwen-plus', 'qwen3.6-plus', 'qwen-flash'],
  'qwen3.6-plus': ['qwen-plus-latest', 'qwen-plus', 'qwen-flash'],
  'qwen-turbo': ['qwen-turbo-latest', 'qwen-flash', 'qwen-plus-latest'],
  'qwen-turbo-latest': ['qwen-turbo', 'qwen-flash', 'qwen-plus-latest'],
  'qwen-max': ['qwen-max-latest', 'qwen-plus-latest'],
  'qwen-max-latest': ['qwen-max', 'qwen-plus-latest'],
  'qwen-flash': ['qwen-plus-latest', 'qwen-turbo-latest', 'qwen-plus'],
};

function isQwenProvider(config: CustomEngineSettings) {
  if (config.providerId === 'qwen') {
    return true;
  }

  try {
    return /(^|\.)dashscope(?:-intl|-us)?\.aliyuncs\.com$/i.test(
      new URL(normalizeBaseUrl(config.baseUrl)).hostname,
    );
  } catch {
    return /dashscope(?:-intl|-us)?\.aliyuncs\.com/i.test(config.baseUrl);
  }
}

function getModelResolutionCacheKey(config: CustomEngineSettings) {
  return `${config.providerId ?? ''}|${normalizeBaseUrl(config.baseUrl)}|${config.model}`;
}

function buildCandidateModels(config: CustomEngineSettings) {
  const key = getModelResolutionCacheKey(config);
  const cached = modelResolutionCache.get(key);
  const fallbacks = isQwenProvider(config) ? (QWEN_MODEL_FALLBACKS[config.model] ?? []) : [];
  const ordered = [cached, config.model, ...fallbacks].filter((model): model is string => Boolean(model));

  return Array.from(new Set(ordered));
}

function shouldSkipOtherModelsForStatus(status: number) {
  return status === 401 || status === 403;
}

function isMiniMaxProvider(config: CustomEngineSettings) {
  if (config.providerId === 'minimax') {
    return true;
  }

  try {
    return /(^|\.)api\.minimaxi\.com$/i.test(new URL(normalizeBaseUrl(config.baseUrl)).hostname);
  } catch {
    return /api\.minimaxi\.com/i.test(config.baseUrl);
  }
}

function isAnthropicProvider(config: CustomEngineSettings) {
  if (config.providerId === 'anthropic' || isMiniMaxProvider(config)) {
    return true;
  }

  try {
    return /(^|\.)api\.anthropic\.com$/i.test(new URL(normalizeBaseUrl(config.baseUrl)).hostname);
  } catch {
    return /api\.anthropic\.com/i.test(config.baseUrl);
  }
}

function resolveMiniMaxRootBaseUrl(baseUrl: string) {
  const fallback = 'https://api.minimaxi.com';
  const normalized = normalizeBaseUrl(baseUrl).trim();

  if (!normalized) {
    return fallback;
  }

  const candidate = /^https?:\/\//i.test(normalized) ? normalized : `https://${normalized}`;

  try {
    const parsed = new URL(candidate);

    if (!/(^|\.)api\.minimaxi\.com$/i.test(parsed.hostname)) {
      return fallback;
    }

    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return fallback;
  }
}

function resolveAnthropicMessagesUrl(config: CustomEngineSettings) {
  if (isMiniMaxProvider(config)) {
    return buildUrl(resolveMiniMaxRootBaseUrl(config.baseUrl), '/anthropic/v1/messages');
  }

  const fallback = 'https://api.anthropic.com/v1/messages';
  const normalized = normalizeBaseUrl(config.baseUrl).trim();

  if (!normalized) {
    return fallback;
  }

  if (/\/messages$/i.test(normalized)) {
    return normalized;
  }

  if (/\/v1$/i.test(normalized)) {
    return `${normalized}/messages`;
  }

  return `${normalized}/v1/messages`;
}

function getRequestVariants(
  config: CustomEngineSettings,
  model: string,
  systemPrompt: string,
  text: string,
  options?: { maxTokens?: number },
): RequestVariant[] {
  const normalizedBaseUrl = normalizeBaseUrl(config.baseUrl);
  if (isAnthropicProvider(config)) {
    const anthropicHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'anthropic-version': '2023-06-01',
      ...(isMiniMaxProvider(config)
        ? {
            Authorization: `Bearer ${config.apiKey}`,
            'x-api-key': config.apiKey,
          }
        : {
            'x-api-key': config.apiKey,
          }),
    };

    return [
      {
        label: 'Anthropic',
        url: resolveAnthropicMessagesUrl(config),
        headers: anthropicHeaders,
        body: buildAnthropicPayload(config, model, systemPrompt, text, options),
        parseResponse: (response) =>
          stripReasoningArtifacts(
            (response as AnthropicMessageResponse).content
              ?.filter((item) => item.type === 'text' && item.text)
              .map((item) => item.text?.trim() ?? '')
              .join('\n')
              .trim() ?? '',
          ) || undefined,
      },
    ];
  }

  return [
    {
      label: 'OpenAI',
      url: buildUrl(normalizedBaseUrl, '/chat/completions'),
      headers: getHeaders(config.apiKey),
      body: buildPayload(config, model, systemPrompt, text, options),
      parseResponse: (response) => parseOpenAIContent(response as ChatCompletionResponse),
    },
  ];
}

async function getErrorMessage(response: Response) {
  const fallback = `${response.status} ${response.statusText}`;

  try {
    const text = await response.text();

    if (!text) {
      return fallback;
    }

    try {
      const parsed = JSON.parse(text) as {
        error?: { message?: string; type?: string };
        message?: string;
      };
      return parsed.error?.message || parsed.message || text;
    } catch {
      return text;
    }
  } catch {
    return fallback;
  }
}

export class CustomOpenAIEngine implements TranslationEngine {
  id = 'custom' as const;

  constructor(
    private readonly config: CustomEngineSettings,
    private readonly translationConfig: AppSettings['translation'],
  ) {}

  async translateBlocks(input: { blocks: PageBlock[] }): Promise<TranslationResult[]> {
    const targetLanguageLabel = getTargetLanguageLabel(this.translationConfig.targetLanguage);

    return mapWithConcurrency(input.blocks, PAGE_TRANSLATION_CONCURRENCY, async (block) => {
      const translatedText = await this.translateText(
        getWebpageTranslationPrompt(targetLanguageLabel, this.translationConfig),
        block.sourceText,
        {
          maxTokens: estimateMaxTokens(block.sourceText, 'page'),
          timeoutMs: PAGE_REQUEST_TIMEOUT_MS,
        },
      );

      return {
        blockId: block.id,
        sourceText: block.sourceText,
        translatedText,
        engine: this.id,
        cached: false,
        status: 'success',
      } satisfies TranslationResult;
    });
  }

  async translateSelection(input: { text: string }): Promise<string> {
    const targetLanguageLabel = getTargetLanguageLabel(this.translationConfig.targetLanguage);

    return this.translateText(
      getSelectionTranslationPrompt(targetLanguageLabel, this.translationConfig),
      input.text,
      {
        maxTokens: estimateMaxTokens(input.text, 'selection'),
        timeoutMs: SELECTION_REQUEST_TIMEOUT_MS,
      },
    );
  }

  async testConnection(): Promise<ConnectionTestResult> {
    if (!this.config.baseUrl || !this.config.apiKey || !this.config.model) {
      return {
        ok: false,
        message: '请先填写 Base URL、API Key 和 Model。',
      };
    }

    const candidateModels = buildCandidateModels(this.config);
    const errors: string[] = [];

    for (const model of candidateModels) {
      const variants = getRequestVariants(
        this.config,
        model,
        'You are a helpful assistant.',
        'Reply with OK only.',
        { maxTokens: 8 },
      );

      for (const variant of variants) {
        let response: Response;

        try {
          response = await fetchWithTimeout(
            variant.url,
            {
              method: 'POST',
              headers: variant.headers,
              body: JSON.stringify(variant.body),
            },
            CONNECTION_TEST_TIMEOUT_MS,
          );
        } catch (error) {
          const isTimeout = error instanceof Error && error.name === 'AbortError';
          errors.push(
            `${variant.label}[${model}]: ${variant.url} -> ${isTimeout ? `请求超时（>${CONNECTION_TEST_TIMEOUT_MS}ms）` : error instanceof Error ? error.message : '网络请求失败'}`,
          );
          continue;
        }

        if (response.ok) {
          modelResolutionCache.set(getModelResolutionCacheKey(this.config), model);
          return {
            ok: true,
            message:
              model === this.config.model
                ? `连接成功，可以继续使用这个模型。当前通道：${variant.label} · ${variant.url}`
                : `连接成功，已自动切换为可用模型 ${model}。当前通道：${variant.label} · ${variant.url}`,
          };
        }

        errors.push(
          `${variant.label}[${model}] ${response.status}: ${variant.url} -> ${await getErrorMessage(response)}`,
        );

        if (shouldSkipOtherModelsForStatus(response.status)) {
          return {
            ok: false,
            message: `连接失败：${errors.join(' | ')}`,
          };
        }
      }
    }

    return {
      ok: false,
      message: `连接失败：${errors.join(' | ')}`,
    };
  }

  private async translateText(
    systemPrompt: string,
    text: string,
    options?: { maxTokens?: number; timeoutMs?: number },
  ) {
    if (!this.config.baseUrl || !this.config.apiKey || !this.config.model) {
      throw new Error('自定义模型配置不完整，请检查 Base URL、API Key 和 Model。');
    }

    const candidateModels = buildCandidateModels(this.config);
    const errors: string[] = [];

    for (const model of candidateModels) {
      const variants = getRequestVariants(this.config, model, systemPrompt, text, {
        maxTokens: options?.maxTokens,
      });

      for (const variant of variants) {
        const maxAttempts = TRANSLATE_MAX_ATTEMPTS;

        for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
          let response: Response;

          try {
            response = await fetchWithTimeout(
              variant.url,
              {
                method: 'POST',
                headers: variant.headers,
                body: JSON.stringify(variant.body),
              },
              options?.timeoutMs ?? PAGE_REQUEST_TIMEOUT_MS,
            );
          } catch (error) {
            const isTimeout = error instanceof Error && error.name === 'AbortError';
            const message = isTimeout
              ? `请求超时（>${options?.timeoutMs ?? PAGE_REQUEST_TIMEOUT_MS}ms）`
              : error instanceof Error
                ? error.message
                : '网络请求失败';

            if (attempt < maxAttempts) {
              await sleep(getRetryDelayMs(attempt));
              continue;
            }

            errors.push(`${variant.label}[${model}]: ${variant.url} -> ${message}`);
            break;
          }

          if (!response.ok) {
            const message = await getErrorMessage(response);

            if (shouldRetryStatus(response.status) && attempt < maxAttempts) {
              await sleep(getRetryDelayMs(attempt));
              continue;
            }

            errors.push(`${variant.label}[${model}] ${response.status}: ${variant.url} -> ${message}`);

            if (shouldSkipOtherModelsForStatus(response.status)) {
              throw new Error(`翻译请求失败：${errors.join(' | ')}`);
            }
            break;
          }

          const translatedText = variant.parseResponse(await response.json());

          if (translatedText) {
            modelResolutionCache.set(getModelResolutionCacheKey(this.config), model);
            return translatedText;
          }

          if (attempt < maxAttempts) {
            await sleep(getRetryDelayMs(attempt));
            continue;
          }

          errors.push(`${variant.label}[${model}]: ${variant.url} -> 模型返回为空`);
        }
      }
    }

    throw new Error(`翻译请求失败：${errors.join(' | ')}`);
  }
}

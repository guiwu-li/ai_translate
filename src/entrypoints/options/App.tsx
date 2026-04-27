import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Field, SelectInput, TextInput } from '../../components/ui/field';
import { APP_NAME, MESSAGE_TYPES } from '../../shared/constants';
import {
  getDefaultProvider,
  getProviderById,
  isModelConfigured,
  MODEL_PRESET_PROVIDERS,
} from '../../shared/model-presets';
import {
  DEFAULT_TARGET_LANGUAGE,
  getTargetLanguageLabel,
  TARGET_LANGUAGE_OPTIONS,
} from '../../shared/target-languages';
import type { AppSettings } from '../../shared/types';
import { getSettings, saveSettings } from '../../storage/settings';

function ensureProviderSettings(settings: AppSettings) {
  const fallback = getDefaultProvider();
  const provider = getProviderById(settings.customEngine.providerId ?? '') ?? fallback;
  const modelExists = provider.models.some((model) => model.id === settings.customEngine.model);
  const selectedModel = modelExists ? settings.customEngine.model : provider.models[0]?.id ?? '';
  const fixedTemperature = 0.2;

  return {
    ...settings,
    customEngine: {
      ...settings.customEngine,
      providerId: provider.id,
      baseUrl: provider.baseUrl,
      model: selectedModel,
      temperature: fixedTemperature,
    },
  };
}

const STYLE_PRESET_OPTIONS = [
  { value: 'faithful', label: '忠实原文' },
  { value: 'natural', label: '自然流畅' },
  { value: 'concise', label: '简洁表达' },
] as const;

function getEndpointParts(baseUrl: string) {
  const trimmed = baseUrl.trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return {
      host: parsed.host,
      path: pathname,
    };
  } catch {
    return {
      host: trimmed || '未配置',
      path: '',
    };
  }
}

function getApiKeyHint(providerId: string) {
  if (providerId === 'gemini') {
    return '建议填写 Google AI Studio API Key（常见前缀为 AIza）。';
  }

  return '接口地址已自动配置，只需要填写 API Key。';
}

export function App() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [status, setStatus] = useState('正在加载设置…');
  const [isSaving, setIsSaving] = useState(false);
  const [isQuickStarting, setIsQuickStarting] = useState(false);
  const [lastConnectionPassed, setLastConnectionPassed] = useState(false);

  useEffect(() => {
    void getSettings().then((next) => {
      const normalized = ensureProviderSettings(next);
      setSettings(normalized);
      setStatus('先设置目标语言，再选模型服务并填写 API Key，就可以开始测试翻译。');
      setLastConnectionPassed(false);
    });
  }, []);

  const provider = useMemo(() => {
    if (!settings) {
      return getDefaultProvider();
    }

    return getProviderById(settings.customEngine.providerId ?? '') ?? getDefaultProvider();
  }, [settings]);
  const endpoint = useMemo(() => getEndpointParts(provider.baseUrl), [provider.baseUrl]);
  const logoUrl = chrome.runtime.getURL('icons/icon-32.png');

  const currentModel = provider.models.find((item) => item.id === settings?.customEngine.model);
  const configured = settings ? isModelConfigured(settings.customEngine) : false;

  function updateTranslation<K extends keyof AppSettings['translation']>(
    key: K,
    value: AppSettings['translation'][K],
  ) {
    setSettings((current) =>
      current
        ? {
            ...current,
            translation: {
              ...current.translation,
              [key]: value,
            },
          }
        : current,
    );
  }

  function updateCustomEngine<K extends keyof AppSettings['customEngine']>(
    key: K,
    value: AppSettings['customEngine'][K],
  ) {
    setSettings((current) =>
      current
        ? {
            ...current,
            customEngine: {
              ...current.customEngine,
              [key]: value,
            },
          }
        : current,
    );
  }

  function updateProvider(providerId: string) {
    const nextProvider = getProviderById(providerId);

    if (!nextProvider) {
      return;
    }

    setSettings((current) =>
      current
        ? {
            ...current,
            customEngine: {
              ...current.customEngine,
              providerId: nextProvider.id,
              baseUrl: nextProvider.baseUrl,
              model: nextProvider.models[0]?.id ?? '',
            },
          }
        : current,
    );
  }

  async function handleSave() {
    if (!settings) {
      return;
    }

    const normalized = ensureProviderSettings(settings);
    setIsSaving(true);

    try {
      await saveSettings(normalized);
      const persisted = ensureProviderSettings(await getSettings());
      setSettings(persisted);
      setStatus(
        isModelConfigured(persisted.customEngine)
          ? `设置已保存。当前目标语言：${getTargetLanguageLabel(persisted.translation.targetLanguage)}。`
          : '设置已保存，但本地配置里仍缺少 API Key，暂时还不能翻译。',
      );
      setLastConnectionPassed(false);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '保存失败。');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleTestConnection() {
    if (!settings) {
      return;
    }

    const normalized = ensureProviderSettings(settings);

    if (!isModelConfigured(normalized.customEngine)) {
      setStatus('请先完成模型配置，至少需要选择服务商、模型并填写 API Key。');
      return;
    }

    setIsSaving(true);

    try {
      await saveSettings(normalized);
      const persisted = ensureProviderSettings(await getSettings());
      setSettings(persisted);
      setStatus('配置已保存，正在测试模型连接…');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '保存失败。');
      setIsSaving(false);
      return;
    }

    try {
      const response = (await chrome.runtime.sendMessage({
        type: MESSAGE_TYPES.testEngine,
        payload: {
          providerId: normalized.customEngine.providerId,
          baseUrl: normalized.customEngine.baseUrl,
          apiKey: normalized.customEngine.apiKey,
          model: normalized.customEngine.model,
        },
      })) as { ok: boolean; message: string };

      setStatus(response.ok ? `配置已保存。${response.message}` : response.message);
      setLastConnectionPassed(response.ok);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '测试连接失败。');
      setLastConnectionPassed(false);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleQuickStartTranslation() {
    setIsQuickStarting(true);

    try {
      const currentTab = await chrome.tabs.getCurrent();
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const candidateTab = tabs
        .filter((tab) => {
          if (!tab.id || tab.id === currentTab?.id || !tab.url) {
            return false;
          }

          return /^https?:\/\//i.test(tab.url);
        })
        .sort((left, right) => (right.lastAccessed ?? 0) - (left.lastAccessed ?? 0))[0];

      if (!candidateTab?.id) {
        setStatus('没找到可翻译网页。请先打开一个网页标签页，再点“立即开始翻译”。');
        return;
      }

      await chrome.tabs.update(candidateTab.id, { active: true });
      const response = (await chrome.tabs.sendMessage(candidateTab.id, {
        type: MESSAGE_TYPES.startPageTranslation,
      })) as { ok?: boolean; message?: string };
      setStatus(response?.message ?? '已切换到网页，可直接开始翻译。');
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : '切换网页后启动翻译失败，请回到插件 Popup 手动点“翻译全页面”。',
      );
    } finally {
      setIsQuickStarting(false);
    }
  }

  if (!settings) {
    return (
      <main className="app-shell min-h-screen p-6">
        <div className="mx-auto max-w-5xl text-sm text-muted">正在初始化设置页…</div>
      </main>
    );
  }

  return (
    <main className="app-shell min-h-screen px-5 py-7 text-ink">
      <div className="mx-auto max-w-5xl">
        <section className="hero-strip mb-6 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <img alt="logo" className="h-10 w-10 rounded-[12px]" src={logoUrl} />
              <div>
                <div className="brand-badge">Model Setup</div>
                <h1 className="m-0 mt-2 text-3xl font-semibold tracking-[0.01em]">{APP_NAME} 设置</h1>
                <p className="m-0 mt-1.5 max-w-2xl text-sm leading-7 text-muted">{status}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button className="h-10 min-w-[98px]" onClick={() => void handleSave()} variant="secondary">
                仅保存
              </Button>
              <Button className="h-10 min-w-[118px]" disabled={isSaving} onClick={() => void handleTestConnection()}>
                {isSaving ? '测试中…' : '保存并测试'}
              </Button>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            <span className="pill-chip">{provider.name}</span>
            <span className="pill-chip">{settings.customEngine.model}</span>
            <span className="pill-chip">{getTargetLanguageLabel(settings.translation.targetLanguage)}</span>
          </div>
        </section>

        <div className="grid gap-5">
          {!configured ? (
            <Card
              title="先完成模型配置"
              description="当前还不能翻译网页。请先选择一个模型服务，并填入对应 API Key。"
              tone="warning"
            >
              <div className="rounded-panel border border-[#ffd8a8] bg-white/70 px-4 py-3 text-sm leading-6 text-[#8a5b14]">
                没有完成配置时，Popup 会提示你先去设置页。配置完成后就可以直接在网页里翻译。
              </div>
            </Card>
          ) : null}

          {lastConnectionPassed ? (
            <Card
              title="连接已验证"
              description="可以马上回到网页，直接开始翻译。"
              tone="highlight"
            >
              <div className="rounded-panel border border-[#aee4dd] bg-white/76 px-4 py-3 text-sm leading-6 text-[#2d6a68]">
                这一步会自动切回你最近打开的网页标签页，并发起“翻译全页面”。
              </div>
              <Button
                className="mt-3 h-10 min-w-[132px]"
                disabled={isQuickStarting}
                onClick={() => void handleQuickStartTranslation()}
              >
                {isQuickStarting ? '正在启动…' : '立即开始翻译'}
              </Button>
            </Card>
          ) : null}

          <Card
            title="大模型配置"
            description="选服务商、选模型、填 API Key。其余都交给插件自动处理。"
            tone="highlight"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="模型服务" hint="内置常见的国内与国外模型服务。">
                <SelectInput value={provider.id} onChange={(event) => updateProvider(event.target.value)}>
                  <optgroup label="国内常用">
                    {MODEL_PRESET_PROVIDERS.filter((item) => item.region === 'domestic').map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="国外常用">
                    {MODEL_PRESET_PROVIDERS.filter((item) => item.region === 'global').map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </optgroup>
                </SelectInput>
              </Field>

              <Field label="目标语言" hint="只设置目标语言，系统自动识别原语言。">
                <SelectInput
                  value={settings.translation.targetLanguage || DEFAULT_TARGET_LANGUAGE}
                  onChange={(event) => updateTranslation('targetLanguage', event.target.value)}
                >
                  {TARGET_LANGUAGE_OPTIONS.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.label}
                    </option>
                  ))}
                </SelectInput>
              </Field>

              <Field label="模型" hint={currentModel?.description ?? '选择一个适合网页翻译的模型。'}>
                <SelectInput
                  value={settings.customEngine.model}
                  onChange={(event) => updateCustomEngine('model', event.target.value)}
                >
                  {provider.models.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </SelectInput>
              </Field>

              <Field label="API Key" hint={getApiKeyHint(provider.id)}>
                <TextInput
                  autoComplete="off"
                  placeholder={provider.apiKeyPlaceholder}
                  type="password"
                  value={settings.customEngine.apiKey}
                  onChange={(event) => updateCustomEngine('apiKey', event.target.value)}
                />
              </Field>

              <div className="md:col-span-2 grid gap-3 md:grid-cols-2">
                <div className="rounded-[14px] border border-line bg-white/74 px-4 py-3 text-sm">
                  <div className="font-medium text-ink">连接端点</div>
                  <dl className="info-grid mt-2 text-sm leading-6">
                    <dt>Provider</dt>
                    <dd>{provider.name}</dd>
                    <dt>Endpoint Host</dt>
                    <dd>{endpoint.host}</dd>
                    <dt>Endpoint Path</dt>
                    <dd className="font-mono text-[12px]">{endpoint.path}</dd>
                  </dl>
                </div>
                <div className="rounded-[14px] border border-line bg-white/74 px-4 py-3 text-sm">
                  <div className="font-medium text-ink">当前配置</div>
                  <dl className="info-grid mt-2 text-sm leading-6">
                    <dt>Model</dt>
                    <dd>{settings.customEngine.model}</dd>
                    <dt>目标语言</dt>
                    <dd>{getTargetLanguageLabel(settings.translation.targetLanguage)}</dd>
                  </dl>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-[14px] border border-line bg-white/78 px-4 py-3 text-sm leading-6 text-muted">
              API Key 仅保存在当前浏览器本地存储，不经过我们的服务器。翻译文本会直接发送到你选择的模型服务商。
            </div>
          </Card>

          <Card title="翻译风格" description="保持简单，只保留一个风格预设选项。">
            <Field label="翻译风格预设" hint="用于控制整体语言风格。">
              <SelectInput
                value={settings.translation.stylePreset}
                onChange={(event) =>
                  updateTranslation('stylePreset', event.target.value as AppSettings['translation']['stylePreset'])
                }
              >
                {STYLE_PRESET_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </SelectInput>
            </Field>
          </Card>
        </div>
      </div>
    </main>
  );
}

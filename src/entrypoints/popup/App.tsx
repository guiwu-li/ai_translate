import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { APP_NAME, MESSAGE_TYPES } from '../../shared/constants';
import { getProviderById, isModelConfigured } from '../../shared/model-presets';
import { getTargetLanguageLabel } from '../../shared/target-languages';
import type { GetPageStateResponse, StartPageTranslationResponse } from '../../shared/messages';
import type { AppSettings } from '../../shared/types';
import { getSettings } from '../../storage/settings';

type PopupState = {
  activeTabId: number | null;
  hostname: string;
  pageState: GetPageStateResponse | null;
  settings: AppSettings | null;
  message: string;
};

async function getActiveTab() {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return activeTab;
}

function isTranslatablePage(url: URL | null) {
  if (!url) {
    return false;
  }

  return url.protocol === 'http:' || url.protocol === 'https:';
}

export function App() {
  const [state, setState] = useState<PopupState>({
    activeTabId: null,
    hostname: '',
    pageState: null,
    settings: null,
    message: '准备就绪，翻译结果会直接显示在网页段落下方。',
  });
  const [isWorking, setIsWorking] = useState(false);

  const configured = state.settings ? isModelConfigured(state.settings.customEngine) : false;
  const provider = getProviderById(state.settings?.customEngine.providerId ?? '');
  const hasAnyTranslation =
    ((state.pageState?.translatedCount ?? 0) + (state.pageState?.selectionTranslatedCount ?? 0)) > 0;
  const isPageTranslating = state.pageState?.isTranslating ?? false;
  const logoUrl = chrome.runtime.getURL('icons/icon-32.png');

  async function refresh() {
    const activeTab = await getActiveTab();
    const pageUrl = activeTab?.url ? new URL(activeTab.url) : null;
    const settings = await getSettings();
    let pageState: GetPageStateResponse | null = null;

    if (activeTab?.id && isTranslatablePage(pageUrl)) {
      try {
        pageState = (await chrome.tabs.sendMessage(activeTab.id, {
          type: MESSAGE_TYPES.getPageState,
        })) as GetPageStateResponse;
      } catch {
        pageState = null;
      }
    }

    setState({
      activeTabId: activeTab?.id ?? null,
      hostname: pageUrl?.hostname ?? '',
      pageState,
      settings,
      message: isModelConfigured(settings.customEngine)
        ? `当前使用 ${getProviderById(settings.customEngine.providerId ?? '')?.name ?? '自定义服务'} · ${settings.customEngine.model}`
        : '还没有完成模型配置，请先去设置页填写 API Key。',
    });
  }

  useEffect(() => {
    void refresh();

    const handleStorageChanged: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (
      changes,
      areaName,
    ) => {
      if (areaName === 'local' && changes['bt:settings']) {
        void refresh();
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChanged);

    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChanged);
    };
  }, []);

  async function sendPageMessage(type: string, options?: { requiresConfigured?: boolean }) {
    const requiresConfigured = options?.requiresConfigured ?? true;

    if (!state.activeTabId || (requiresConfigured && !configured)) {
      return;
    }

    setIsWorking(true);
    try {
      const response = (await chrome.tabs.sendMessage(state.activeTabId, {
        type,
      })) as StartPageTranslationResponse;

      setState((current) => {
        if (type === MESSAGE_TYPES.clearPageTranslation) {
          return {
            ...current,
            message: response.message,
            pageState: current.pageState
              ? {
                  ...current.pageState,
                  translatedCount: 0,
                  selectionTranslatedCount: 0,
                  isTranslating: false,
                }
              : current.pageState,
          };
        }

        return {
          ...current,
          message: response.message,
        };
      });
      await refresh();
    } catch (error) {
      setState((current) => ({
        ...current,
        message: error instanceof Error ? error.message : '无法与当前页面建立连接。',
      }));
      await refresh();
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <main className="popup-shell w-[372px] p-3.5 text-ink">
      <section className="hero-strip mb-2.5 p-3.5">
        <div className="mb-2 flex items-center gap-2.5">
          <img alt="logo" className="h-8 w-8 rounded-[10px]" src={logoUrl} />
          <div>
            <div className="brand-badge">AI Translate</div>
            <h1 className="m-0 mt-1 text-[15px] font-semibold leading-5">{APP_NAME}</h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="pill-chip">{provider?.name ?? '未配置服务'}</span>
          <span className="pill-chip">{state.settings?.customEngine.model ?? '未配置模型'}</span>
          <span className="pill-chip">
            {getTargetLanguageLabel(state.settings?.translation.targetLanguage ?? 'zh-CN')}
          </span>
        </div>
      </section>

      <div className="flex flex-col gap-2.5">
        {!configured ? (
          <Card
            title="先完成模型配置"
            description="当前还不能翻译网页。只需要选一个常用模型服务并填写 API Key。"
            tone="warning"
            className="p-3.5"
          >
            <div className="mb-3 rounded-panel border border-[#ffd8a8] bg-white/70 px-3 py-2.5 text-[12px] leading-5 text-[#8a5b14]">
              推荐先去设置页完成配置，保存后回到当前网页就能直接开始测试。
            </div>
            <Button className="h-9 w-full text-[12px]" onClick={() => void chrome.runtime.openOptionsPage()}>
              去配置模型
            </Button>
          </Card>
        ) : null}

        <Card
          title="页面翻译"
          description={state.hostname ? `当前站点：${state.hostname}` : '请切换到一个网页标签页后再试。'}
          tone="highlight"
          className="p-3.5"
        >
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              className="h-9 text-[12px]"
              disabled={!state.activeTabId || isWorking || !configured || isPageTranslating}
              onClick={() =>
                void sendPageMessage(MESSAGE_TYPES.startPageTranslation, {
                  requiresConfigured: true,
                })
              }
            >
              翻译全页面
            </Button>
            <Button
              className={`h-9 text-[12px] ${
                isPageTranslating
                  ? 'border-[#f2c69b] bg-[#fff5ec] text-[#9c4f1b] hover:bg-[#ffefdf]'
                  : 'border border-line bg-white/95 text-ink hover:bg-[#edf9f6]'
              }`}
              disabled={!state.activeTabId || isWorking || (!hasAnyTranslation && !isPageTranslating)}
              onClick={() =>
                void sendPageMessage(MESSAGE_TYPES.clearPageTranslation, {
                  requiresConfigured: false,
                })
              }
              variant="secondary"
            >
              {isPageTranslating ? '取消翻译' : '清除译文'}
            </Button>
          </div>
          <div className="mt-2.5 rounded-[12px] border border-[#d5e9ea] bg-white/78 px-3 py-2 text-[12px] leading-5 text-[#52747b]">
            {state.message}
          </div>
        </Card>

        <Card title="当前设置" description="保持最少配置，专注网页阅读体验。" className="p-3.5">
          <div className="rounded-panel border border-line bg-white/74 px-3 py-2.5 text-[12px]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">当前服务</span>
              <strong>{provider?.name ?? '未配置'}</strong>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-muted">当前模型</span>
              <strong>{state.settings?.customEngine.model || '未配置'}</strong>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-muted">目标语言</span>
              <strong>{getTargetLanguageLabel(state.settings?.translation.targetLanguage ?? 'zh-CN')}</strong>
            </div>
          </div>

          <Button
            className="mt-2.5 h-9 w-full text-[12px]"
            onClick={() => void chrome.runtime.openOptionsPage()}
            variant="secondary"
          >
            修改设置
          </Button>
        </Card>
      </div>
    </main>
  );
}

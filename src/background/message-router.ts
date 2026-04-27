import { splitCachedBlocks, writeCache } from './cache-manager';
import { createEngine } from './engine-manager';
import { MESSAGE_TYPES } from '../shared/constants';
import { getSettings } from '../storage/settings';
import type {
  TestEngineRequest,
  TranslateBlocksRequest,
  TranslateSelectionRequest,
} from '../shared/messages';
import { CustomOpenAIEngine } from '../engines/custom-openai-engine';

type RuntimeResponse = {
  ok: boolean;
  message?: string;
  [key: string]: unknown;
};

async function handleTranslateBlocks(request: TranslateBlocksRequest) {
  const settings = await getSettings();
  const engine = createEngine(settings);
  const { cachedResults, uncachedBlocks } = await splitCachedBlocks(request.blocks, settings);
  const translatedResults = uncachedBlocks.length
    ? await engine.translateBlocks({
        blocks: uncachedBlocks,
      })
    : [];

  await writeCache(request.blocks, translatedResults, settings);

  return {
    ok: true,
    message: `已处理 ${cachedResults.length + translatedResults.length} 个段落。`,
    translations: [...cachedResults, ...translatedResults],
  };
}

async function handleTranslateSelection(request: TranslateSelectionRequest) {
  const settings = await getSettings();
  const engine = createEngine(settings);
  const translatedText = await engine.translateSelection({
    text: request.text,
  });

  return {
    ok: true,
    translatedText,
    message: '翻译完成。',
  };
}

async function handleTestEngine(request: TestEngineRequest) {
  const engine = new CustomOpenAIEngine({
    providerId: request.providerId,
    baseUrl: request.baseUrl,
    apiKey: request.apiKey,
    model: request.model,
  }, {
    targetLanguage: 'zh-CN',
    stylePreset: 'faithful',
    terminology: '',
    styleNotes: '',
  });

  return engine.testConnection?.();
}

export function setupMessageRouter() {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const run = async (): Promise<RuntimeResponse> => {
      switch (message?.type) {
        case MESSAGE_TYPES.translateBlocks:
          return handleTranslateBlocks(message.payload as TranslateBlocksRequest);
        case MESSAGE_TYPES.translateSelection:
          return handleTranslateSelection(message.payload as TranslateSelectionRequest);
        case MESSAGE_TYPES.testEngine:
          return (await handleTestEngine(message.payload as TestEngineRequest)) ?? {
            ok: false,
            message: '连接测试未返回结果。',
          };
        default:
          return {
            ok: false,
            message: '未知消息类型。',
          };
      }
    };

    void run()
      .then(sendResponse)
      .catch((error: unknown) => {
        const messageText = error instanceof Error ? error.message : '处理消息时发生未知错误。';
        sendResponse({
          ok: false,
          message: messageText,
        } satisfies RuntimeResponse);
      });

    return true;
  });
}

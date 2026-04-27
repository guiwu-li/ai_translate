import { hashString } from '../shared/hash';
import type { AppSettings, PageBlock, TranslationResult } from '../shared/types';

const CACHE_PREFIX = 'bt:cache:';

type CacheEntry = {
  translatedText: string;
  updatedAt: number;
};

function getModelDigest(settings: AppSettings) {
  const { customEngine } = settings;
  return hashString(
    [
      customEngine.baseUrl,
      customEngine.model,
      customEngine.systemPrompt ?? '',
      settings.translation.targetLanguage,
      settings.translation.stylePreset,
      settings.translation.terminology,
      settings.translation.styleNotes,
    ].join('|'),
  );
}

export function getCacheKey(block: PageBlock, settings: AppSettings) {
  return `${CACHE_PREFIX}${hashString(
    [block.pageUrl, block.sourceText, getModelDigest(settings)].join('|'),
  )}`;
}

export async function getCachedResult(block: PageBlock, settings: AppSettings) {
  const cacheKey = getCacheKey(block, settings);
  const result = await chrome.storage.local.get(cacheKey);
  const entry = result[cacheKey] as CacheEntry | undefined;

  if (!entry) {
    return null;
  }

  return entry;
}

export async function setCachedResult(
  block: PageBlock,
  settings: AppSettings,
  translatedText: string,
) {
  const cacheKey = getCacheKey(block, settings);
  const entry: CacheEntry = {
    translatedText,
    updatedAt: Date.now(),
  };

  await chrome.storage.local.set({
    [cacheKey]: entry,
  });
}

export function toCachedTranslationResult(
  block: PageBlock,
  settings: AppSettings,
  cachedText: string,
): TranslationResult {
  return {
    blockId: block.id,
    sourceText: block.sourceText,
    translatedText: cachedText,
    engine: 'custom',
    cached: true,
    status: 'success',
  };
}

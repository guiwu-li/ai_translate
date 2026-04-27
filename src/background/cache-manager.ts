import { getCachedResult, setCachedResult, toCachedTranslationResult } from '../storage/cache';
import type { AppSettings, PageBlock, TranslationResult } from '../shared/types';
import { mapWithConcurrency } from './request-queue';

const CACHE_LOOKUP_CONCURRENCY = 36;

export async function splitCachedBlocks(blocks: PageBlock[], settings: AppSettings) {
  const resolved = await mapWithConcurrency(
    blocks,
    CACHE_LOOKUP_CONCURRENCY,
    async (block) => ({
      block,
      cached: await getCachedResult(block, settings),
    }),
  );

  const cachedResults: TranslationResult[] = [];
  const uncachedBlocks: PageBlock[] = [];

  for (const item of resolved) {
    const { block, cached } = item;

    if (cached) {
      cachedResults.push(toCachedTranslationResult(block, settings, cached.translatedText));
      continue;
    }

    uncachedBlocks.push(block);
  }

  return { cachedResults, uncachedBlocks };
}

export async function writeCache(
  blocks: PageBlock[],
  translations: TranslationResult[],
  settings: AppSettings,
) {
  const blockMap = new Map(blocks.map((block) => [block.id, block]));

  await Promise.all(
    translations
      .filter((item) => item.status === 'success')
      .map(async (translation) => {
        const block = blockMap.get(translation.blockId);

        if (!block) {
          return;
        }

        await setCachedResult(block, settings, translation.translatedText);
      }),
  );
}

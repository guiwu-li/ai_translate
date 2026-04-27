import { hashString } from '../shared/hash';

const PAGE_HISTORY_PREFIX = 'bt:page:translated:';

type PageHistoryEntry = {
  pageUrl: string;
  updatedAt: number;
};

function getPageHistoryKey(pageUrl: string) {
  return `${PAGE_HISTORY_PREFIX}${hashString(pageUrl)}`;
}

export async function markPageTranslated(pageUrl: string) {
  const key = getPageHistoryKey(pageUrl);
  const entry: PageHistoryEntry = {
    pageUrl,
    updatedAt: Date.now(),
  };

  await chrome.storage.local.set({
    [key]: entry,
  });
}

export async function hasPageTranslationRecord(pageUrl: string) {
  const key = getPageHistoryKey(pageUrl);
  const result = await chrome.storage.local.get(key);
  return Boolean(result[key]);
}

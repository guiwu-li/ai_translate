import { extractPageBlocks } from '../content/block-extractor';
import { observePageChanges } from '../content/observer';
import { clearTranslations, renderTranslations } from '../content/renderer';
import { getSelectionRect, readSelectionText } from '../content/selection';
import {
  APP_NAME,
  MESSAGE_TYPES,
  OVERLAY_HOST_ID,
  SELECTION_TRANSLATION_ATTR,
  SELECTION_PANEL_ID,
} from '../shared/constants';
import { isModelConfigured } from '../shared/model-presets';
import { hasPageTranslationRecord, markPageTranslated } from '../storage/page-history';
import { getSettings } from '../storage/settings';
import { normalizeWhitespace } from '../shared/language';
import type {
  GetPageStateResponse,
  StartPageTranslationResponse,
  TranslateBlocksResponse,
  TranslateSelectionResponse,
} from '../shared/messages';
import type { TranslationResult } from '../shared/types';

type OverlayTone = 'neutral' | 'success' | 'error';

type TranslationOptions = {
  silent?: boolean;
};

type SelectionTranslationState = 'pending' | 'success' | 'error';

const OVERLAY_AUTO_HIDE_MS = 1600;
const SELECTION_TRANSLATION_CONCURRENCY = 12;
const SELECTION_TRANSLATION_TIMEOUT_MS = 30000;
const FIRST_SCREEN_FAST_LANE_COUNT = 10;
const FIRST_SCREEN_FAST_LANE_CONCURRENCY = 10;
const FIRST_SCREEN_FAST_LANE_WAIT_MS = 1200;
const FAST_LANE_WAIT_TIMEOUT_MARKER = '__BT_FAST_LANE_WAIT_TIMEOUT__';
const SECOND_SCREEN_FAST_LANE_COUNT = 8;
const SECOND_SCREEN_FAST_LANE_WAIT_MS = 1000;
const SECOND_SCREEN_FAST_LANE_TIMEOUT_MARKER = '__BT_SECOND_SCREEN_FAST_LANE_TIMEOUT__';
const FIRST_SCREEN_PARAGRAPH_CONCURRENCY = 10;
const FIRST_SCREEN_PENDING_PLACEHOLDER_COUNT = 12;
const FIRST_SCREEN_CHUNK_SIZE = 3;
const SECOND_SCREEN_CHUNK_SIZE = 12;
const LATER_SCREEN_CHUNK_SIZE = 16;
const SCREEN_CHUNK_PREFETCH = 3;
const REQUEST_TRANSLATIONS_TIMEOUT_MS = 45000;
const ENABLE_FLOATING_OVERLAY = false;
let overlayAutoHideTimer: number | null = null;
type ExtractedPageBlocks = ReturnType<typeof extractPageBlocks>;

function escapeHtml(input: string) {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function ensureOverlayHost() {
  let host = document.getElementById(OVERLAY_HOST_ID);

  if (host) {
    return host;
  }

  host = document.createElement('div');
  host.id = OVERLAY_HOST_ID;
  host.style.position = 'fixed';
  host.style.right = '18px';
  host.style.bottom = '84px';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'auto';

  const shadow = host.attachShadow({ mode: 'open' });
  const panel = document.createElement('div');
  panel.setAttribute('data-role', 'panel');
  panel.style.display = 'none';
  panel.style.minWidth = '280px';
  panel.style.maxWidth = '360px';
  panel.style.padding = '14px 16px 12px';
  panel.style.border = '1px solid rgba(191, 224, 224, 0.95)';
  panel.style.borderRadius = '14px';
  panel.style.background =
    'linear-gradient(180deg, rgba(244,255,253,0.96), rgba(255,255,255,0.93))';
  panel.style.boxShadow = '0 12px 30px rgba(62,121,131,0.12)';
  panel.style.fontFamily = 'Inter, "PingFang SC", "Noto Sans SC", system-ui, sans-serif';
  panel.style.color = '#17313A';
  panel.style.backdropFilter = 'blur(14px)';
  panel.style.pointerEvents = 'auto';
  shadow.appendChild(panel);

  shadow.addEventListener('click', (event) => {
    const actionNode = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-action="close-overlay"]',
    );

    if (!actionNode) {
      return;
    }

    hideOverlay();
  });

  document.documentElement.appendChild(host);
  return host;
}

function setOverlayContent(title: string, body: string, tone: OverlayTone = 'neutral') {
  if (!ENABLE_FLOATING_OVERLAY) {
    return;
  }

  const host = ensureOverlayHost();
  const panel = host.shadowRoot?.querySelector<HTMLElement>('[data-role="panel"]');

  if (!panel) {
    return;
  }

  const accent =
    tone === 'success' ? '#35A79C' : tone === 'error' ? '#DC7C52' : 'rgba(53, 167, 156, 0.2)';
  panel.style.display = 'block';
  panel.style.borderLeft = `3px solid ${accent}`;
  panel.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px;">
      <div style="font-size: 13px; color: #5E7C80;">${escapeHtml(APP_NAME)}</div>
      <button
        type="button"
        data-action="close-overlay"
        aria-label="关闭"
        style="appearance:none;border:none;background:transparent;color:#7a9b9f;font-size:15px;line-height:1;cursor:pointer;padding:0 2px;"
      >×</button>
    </div>
    <div style="font-size: 15px; font-weight: 600; margin-bottom: 6px;">${escapeHtml(title)}</div>
    <div style="font-size: 13px; line-height: 1.65; color: #4C6F73; white-space: pre-wrap;">${escapeHtml(body)}</div>
  `;

  if (overlayAutoHideTimer !== null) {
    window.clearTimeout(overlayAutoHideTimer);
    overlayAutoHideTimer = null;
  }

  overlayAutoHideTimer = window.setTimeout(() => {
    hideOverlay();
  }, OVERLAY_AUTO_HIDE_MS);
}

function hideOverlay() {
  if (overlayAutoHideTimer !== null) {
    window.clearTimeout(overlayAutoHideTimer);
    overlayAutoHideTimer = null;
  }

  const panel = document
    .getElementById(OVERLAY_HOST_ID)
    ?.shadowRoot?.querySelector<HTMLElement>('[data-role="panel"]');

  if (panel) {
    panel.style.display = 'none';
  }
}

function removeOverlay() {
  if (overlayAutoHideTimer !== null) {
    window.clearTimeout(overlayAutoHideTimer);
    overlayAutoHideTimer = null;
  }

  document.getElementById(OVERLAY_HOST_ID)?.remove();
}

async function mapWithConcurrency<TItem, TResult>(
  items: TItem[],
  concurrency: number,
  mapper: (item: TItem, index: number) => Promise<TResult>,
): Promise<TResult[]> {
  const safeConcurrency = Math.max(1, concurrency);
  const results = new Array<TResult>(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(safeConcurrency, items.length) }, () => worker()),
  );

  return results;
}

function chunkBlocks(blocks: ExtractedPageBlocks, chunkSize: number) {
  const chunks: Array<ExtractedPageBlocks> = [];
  const safeChunkSize = Math.max(1, chunkSize);

  for (let index = 0; index < blocks.length; index += safeChunkSize) {
    chunks.push(blocks.slice(index, index + safeChunkSize));
  }

  return chunks;
}

function waitForPaint() {
  return new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);

    promise
      .then((value) => {
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        window.clearTimeout(timer);
        reject(error);
      });
  });
}

function toPendingTranslation(block: ExtractedPageBlocks[number]): TranslationResult {
  return {
    blockId: block.id,
    sourceText: block.sourceText,
    translatedText: '正在翻译...',
    engine: 'custom',
    cached: false,
    status: 'success',
  };
}

function toErrorTranslations(blocks: ExtractedPageBlocks, message: string): TranslationResult[] {
  return blocks.map((block) => ({
    blockId: block.id,
    sourceText: block.sourceText,
    translatedText: '',
    engine: 'custom',
    cached: false,
    status: 'error',
    errorMessage: message,
  }));
}

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    let blockMap = new Map<string, HTMLElement>();
    let lastPageUrl = window.location.href;
    let lastSelectionText = '';
    let lastSelectionSegments: Array<{ anchor: HTMLElement | null; text: string }> = [];
    const selectionTranslationNodeMap = new Map<HTMLElement, HTMLElement>();
    const selectionTranslationMetaMap = new Map<
      HTMLElement,
      { runId: number; state: SelectionTranslationState }
    >();
    const canceledSelectionAnchorsByRun = new Map<number, Set<HTMLElement>>();
    let hasActiveTranslations = false;
    let showOriginal = true;
    let isTranslating = false;
    let isFinishingTranslation = false;
    let isAutoTranslatePausedForPage = false;
    let activeRunId = 0;
    let activeSelectionRunId = 0;
    let currentSettings: Awaited<ReturnType<typeof getSettings>> | null = null;

    const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

    function removeSelectionPanel() {
      document.getElementById(SELECTION_PANEL_ID)?.remove();
    }

    function removeSelectionTranslation() {
      selectionTranslationNodeMap.forEach((node) => node.remove());
      selectionTranslationNodeMap.clear();
      selectionTranslationMetaMap.clear();
      canceledSelectionAnchorsByRun.clear();
      activeSelectionRunId += 1;
    }

    function removeSelectionTranslationByAnchor(anchor: HTMLElement) {
      selectionTranslationNodeMap.get(anchor)?.remove();
      selectionTranslationNodeMap.delete(anchor);
      selectionTranslationMetaMap.delete(anchor);
    }

    function removePendingSelectionTranslations() {
      Array.from(selectionTranslationMetaMap.entries()).forEach(([anchor, meta]) => {
        if (meta.state === 'pending') {
          removeSelectionTranslationByAnchor(anchor);
        }
      });
    }

    function markSelectionSegmentCanceled(runId: number, anchor: HTMLElement) {
      const canceledAnchors = canceledSelectionAnchorsByRun.get(runId) ?? new Set<HTMLElement>();
      canceledAnchors.add(anchor);
      canceledSelectionAnchorsByRun.set(runId, canceledAnchors);
    }

    function isSelectionSegmentCanceled(runId: number, anchor: HTMLElement | null) {
      if (!anchor) {
        return false;
      }

      return canceledSelectionAnchorsByRun.get(runId)?.has(anchor) ?? false;
    }

    function getSelectionSegments() {
      const selection = window.getSelection();

      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
        return [];
      }

      const range = selection.getRangeAt(0);
      const container =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? (range.commonAncestorContainer as Element)
          : range.commonAncestorContainer.parentElement;

      if (!container) {
        return [];
      }

      const blockSelector = 'p, li, blockquote, figcaption, h1, h2, h3, h4, h5, h6, pre, td, th, div';
      const selectionRoot =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? (range.commonAncestorContainer as Element)
          : range.commonAncestorContainer.parentElement;

      if (!selectionRoot) {
        return [];
      }

      const segmentMap = new Map<HTMLElement, string[]>();
      const walker = document.createTreeWalker(selectionRoot, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();

      while (node) {
        const textNode = node as Text;
        const rawText = textNode.nodeValue ?? '';

        if (!rawText.trim()) {
          node = walker.nextNode();
          continue;
        }

        try {
          if (!range.intersectsNode(textNode)) {
            node = walker.nextNode();
            continue;
          }
        } catch {
          node = walker.nextNode();
          continue;
        }

        const parentElement = textNode.parentElement;

        if (!parentElement) {
          node = walker.nextNode();
          continue;
        }

        if (parentElement.closest(`[${SELECTION_TRANSLATION_ATTR}]`) || parentElement.closest('[data-bt-translation]')) {
          node = walker.nextNode();
          continue;
        }

        let start = 0;
        let end = rawText.length;

        if (textNode === range.startContainer) {
          start = range.startOffset;
        }

        if (textNode === range.endContainer) {
          end = range.endOffset;
        }

        if (end <= start) {
          node = walker.nextNode();
          continue;
        }

        const fragment = normalizeWhitespace(rawText.slice(start, end));

        if (!fragment) {
          node = walker.nextNode();
          continue;
        }

        const anchor =
          (parentElement.closest(blockSelector) as HTMLElement | null) ??
          (container instanceof HTMLElement ? container : null);

        if (!anchor) {
          node = walker.nextNode();
          continue;
        }

        const collected = segmentMap.get(anchor) ?? [];
        collected.push(fragment);
        segmentMap.set(anchor, collected);
        node = walker.nextNode();
      }

      const segments = Array.from(segmentMap.entries())
        .map(([anchor, parts]) => ({
          anchor,
          text: normalizeWhitespace(parts.join(' ')),
        }))
        .filter((item) => item.text.length > 0);

      return segments;
    }

    function renderSelectionTranslation(
      anchor: HTMLElement | null,
      title: string,
      body: string,
      tone: OverlayTone,
      settings: Awaited<ReturnType<typeof getSettings>>,
      options?: {
        runId?: number;
        state?: SelectionTranslationState;
      },
    ) {
      if (!anchor) {
        setOverlayContent(title, body, tone);
        return;
      }

      const node =
        selectionTranslationNodeMap.get(anchor) ??
        (() => {
          const nextNode = document.createElement('div');
          nextNode.setAttribute(SELECTION_TRANSLATION_ATTR, 'active');
          nextNode.style.margin = '6px 0 2px';
          nextNode.style.display = 'block';
          const shadow = nextNode.attachShadow({ mode: 'open' });
          const style = document.createElement('style');
          style.textContent = `
            :host {
              all: initial;
            }
            .panel {
              margin: 0;
              padding: 0 0 0 10px;
              border-left: 2px solid rgba(37, 99, 235, 0.2);
              font-family: Inter, "PingFang SC", "Noto Sans SC", system-ui, sans-serif;
              word-break: break-word;
            }
            .header {
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 8px;
              margin: 0 0 2px;
            }
            .label {
              margin: 0;
              font-size: 11px;
              line-height: 1.4;
              color: #5E7C80;
              flex: 1;
            }
            .action {
              appearance: none;
              border: 1px solid rgba(174, 210, 214, 0.9);
              background: rgba(255, 255, 255, 0.94);
              color: #44696f;
              border-radius: 999px;
              font-size: 10px;
              line-height: 1;
              padding: 3px 8px;
              cursor: pointer;
            }
            .action:hover {
              background: rgba(241, 251, 249, 0.98);
            }
            .body {
              margin: 0;
              white-space: normal;
            }
          `;
          const panel = document.createElement('div');
          panel.className = 'panel';
          const header = document.createElement('div');
          header.className = 'header';
          const label = document.createElement('div');
          label.className = 'label';
          label.setAttribute('data-role', 'label');
          const action = document.createElement('button');
          action.className = 'action';
          action.type = 'button';
          action.setAttribute('data-role', 'action');
          action.textContent = '移除';
          header.append(label, action);
          const bodyNode = document.createElement('div');
          bodyNode.className = 'body';
          bodyNode.setAttribute('data-role', 'body');
          panel.append(header, bodyNode);
          shadow.append(style, panel);

          shadow.addEventListener('click', (event) => {
            const actionNode = (event.target as HTMLElement | null)?.closest<HTMLElement>(
              '[data-role="action"]',
            );

            if (!actionNode) {
              return;
            }

            const meta = selectionTranslationMetaMap.get(anchor);

            if (meta?.state === 'pending') {
              markSelectionSegmentCanceled(meta.runId, anchor);
            }

            removeSelectionTranslationByAnchor(anchor);
          });

          selectionTranslationNodeMap.set(anchor, nextNode);
          anchor.insertAdjacentElement('afterend', nextNode);
          return nextNode;
        })();

      const accent =
        tone === 'error' ? 'rgba(220,124,82,0.65)' : 'rgba(37,99,235,0.2)';
      const normalizedBody = normalizeWhitespace(body).trim() || body.trim() || '（暂无译文）';
      const headingText = tone === 'error' ? title : '选中段落译文';
      const panel = node.shadowRoot?.querySelector<HTMLElement>('.panel');
      const label = node.shadowRoot?.querySelector<HTMLElement>('[data-role="label"]');
      const bodyNode = node.shadowRoot?.querySelector<HTMLElement>('[data-role="body"]');
      const actionNode = node.shadowRoot?.querySelector<HTMLElement>('[data-role="action"]');
      const renderState =
        options?.state ?? (tone === 'error' ? 'error' : tone === 'neutral' ? 'pending' : 'success');

      if (!panel || !label || !bodyNode || !actionNode) {
        return;
      }

      panel.style.borderLeftColor = accent;
      label.textContent = headingText;
      bodyNode.textContent = normalizedBody;
      bodyNode.style.fontSize = `${settings.ui.translationFontSize}px`;
      bodyNode.style.lineHeight = `${settings.ui.translationLineHeight}`;
      bodyNode.style.color = settings.ui.translationColor;
      actionNode.textContent = renderState === 'pending' ? '取消' : '移除';
      actionNode.setAttribute('aria-label', renderState === 'pending' ? '取消该段翻译' : '移除该段译文');
      actionNode.style.color = renderState === 'pending' ? '#9c4f1b' : '#44696f';

      if (node.previousElementSibling !== anchor) {
        anchor.insertAdjacentElement('afterend', node);
      }

      if (typeof options?.runId === 'number') {
        selectionTranslationMetaMap.set(anchor, {
          runId: options.runId,
          state: renderState,
        });
      }
    }

    function setOriginalVisibility(visible: boolean) {
      blockMap.forEach((element) => {
        if (!element.hasAttribute('data-bt-source')) {
          return;
        }

        const originalDisplay = element.dataset.btOriginalDisplay;
        element.style.display =
          visible && originalDisplay && originalDisplay !== '__empty__'
            ? originalDisplay
            : visible
              ? ''
              : 'none';
      });
    }

    function clearPageTranslationState() {
      activeRunId += 1;
      clearTranslations();
      removeSelectionTranslation();
      blockMap = new Map();
      hasActiveTranslations = false;
      showOriginal = true;
      isFinishingTranslation = false;
    }

    function splitDeferredByScreen(blocks: ExtractedPageBlocks) {
      if (blocks.length === 0) {
        return [] as Array<{ screenIndex: number; blocks: ExtractedPageBlocks }>;
      }

      const screenHeight = Math.max(window.innerHeight, 1);
      const bucketMap = new Map<number, ExtractedPageBlocks>();
      const positionedBlocks = blocks
        .map((block, index) => ({
          block,
          index,
          top: block.element.getBoundingClientRect().top + window.scrollY,
        }))
        .sort((left, right) => {
          if (left.top !== right.top) {
            return left.top - right.top;
          }

          return left.index - right.index;
        });
      const articleStartTop = positionedBlocks[0]?.top ?? 0;

      for (const item of positionedBlocks) {
        const normalizedOffset = Math.max(0, item.top - articleStartTop);
        const screenIndex = Math.floor(normalizedOffset / screenHeight);
        const bucket = bucketMap.get(screenIndex) ?? [];
        bucket.push(item.block);
        bucketMap.set(screenIndex, bucket);
      }

      return Array.from(bucketMap.entries())
        .sort(([left], [right]) => left - right)
        .map(([screenIndex, screenBlocks]) => ({
          screenIndex,
          blocks: [...screenBlocks].sort(
            (left, right) =>
              left.element.getBoundingClientRect().top - right.element.getBoundingClientRect().top,
          ),
        }));
    }

    function formatScreenLabel(screenIndex: number) {
      return screenIndex <= 0 ? '文章首屏' : `文章第 ${screenIndex + 1} 屏`;
    }

    function getScreenChunkSize(screenIndex: number) {
      if (screenIndex <= 0) {
        return FIRST_SCREEN_CHUNK_SIZE;
      }

      if (screenIndex === 1) {
        return SECOND_SCREEN_CHUNK_SIZE;
      }

      return LATER_SCREEN_CHUNK_SIZE;
    }

    async function requestTranslations(blocks: ExtractedPageBlocks) {
      return (await withTimeout(
        chrome.runtime.sendMessage({
          type: MESSAGE_TYPES.translateBlocks,
          payload: {
            blocks: blocks.map(({ element, inViewport, distanceFromViewport, containerScore, ...rest }) => rest),
          },
        }) as Promise<TranslateBlocksResponse>,
        REQUEST_TRANSLATIONS_TIMEOUT_MS,
        `翻译请求超时（>${REQUEST_TRANSLATIONS_TIMEOUT_MS}ms）`,
      )) as TranslateBlocksResponse;
    }

    function toFailedTranslateBlocksResponse(error: unknown): TranslateBlocksResponse {
      return {
        ok: false,
        message: error instanceof Error ? error.message : '翻译请求失败。',
        translations: [],
      };
    }

    async function translateScreenInOrder(
      runId: number,
      batch: { screenIndex: number; blocks: ExtractedPageBlocks },
      totalCount: number,
      settings: Awaited<ReturnType<typeof getSettings>>,
      options: TranslationOptions,
      translatedCountSeed: number,
      isLastScreen: boolean,
    ) {
      const chunkedBlocks = chunkBlocks(batch.blocks, getScreenChunkSize(batch.screenIndex));

      if (chunkedBlocks.length === 0) {
        return translatedCountSeed;
      }

      const screenLabel = formatScreenLabel(batch.screenIndex);
      const inFlight = new Map<number, Promise<TranslateBlocksResponse>>();
      let nextChunkToStart = 0;
      let translatedCount = translatedCountSeed;

      const scheduleChunks = () => {
        while (inFlight.size < SCREEN_CHUNK_PREFETCH && nextChunkToStart < chunkedBlocks.length) {
          const chunkIndex = nextChunkToStart;
          const chunk = chunkedBlocks[chunkIndex];
          const pending = requestTranslations(chunk).catch((error) =>
            toFailedTranslateBlocksResponse(error),
          );
          inFlight.set(chunkIndex, pending);
          nextChunkToStart += 1;
        }
      };

      scheduleChunks();

      for (let chunkIndex = 0; chunkIndex < chunkedBlocks.length; chunkIndex += 1) {
        if (runId !== activeRunId) {
          return translatedCount;
        }

        let responsePromise = inFlight.get(chunkIndex);

        if (!responsePromise) {
          scheduleChunks();
          responsePromise = inFlight.get(chunkIndex);
        }

        if (!responsePromise) {
          continue;
        }

        const response = await responsePromise;
        inFlight.delete(chunkIndex);
        scheduleChunks();

        if (runId !== activeRunId) {
          return translatedCount;
        }

        if (!response.ok) {
          renderTranslations(
            toErrorTranslations(chunkedBlocks[chunkIndex], response.message),
            blockMap,
            settings,
          );
          setOriginalVisibility(showOriginal);
          await waitForPaint();
          if (!options.silent) {
            setOverlayContent(`${screenLabel}翻译失败`, response.message, 'error');
          }
          continue;
        }

        translatedCount += response.translations.length;
        renderTranslations(response.translations, blockMap, settings);
        setOriginalVisibility(showOriginal);
        hasActiveTranslations = hasActiveTranslations || response.translations.length > 0;
        await waitForPaint();

        if (!options.silent) {
          const isScreenDone = chunkIndex === chunkedBlocks.length - 1;
          const isAllDone = isLastScreen && isScreenDone;
          setOverlayContent(
            isAllDone ? '页面翻译完成' : isScreenDone ? `${screenLabel}译文已显示` : `${screenLabel}翻译中`,
            isAllDone
              ? `累计成功显示 ${translatedCount} / ${totalCount} 个段落，首屏到后续内容已按顺序显示。`
              : isScreenDone
                ? `已完成${screenLabel}，累计成功显示 ${translatedCount} / ${totalCount} 段，继续下一屏。`
                : `正在按顺序显示${screenLabel}（${chunkIndex + 1}/${chunkedBlocks.length}），累计 ${translatedCount} 段。`,
            'success',
          );
        }
      }

      return translatedCount;
    }

    async function translateFirstScreenParagraphByParagraph(
      runId: number,
      batch: { screenIndex: number; blocks: ExtractedPageBlocks },
      totalCount: number,
      settings: Awaited<ReturnType<typeof getSettings>>,
      options: TranslationOptions,
      translatedCountSeed: number,
      isLastScreen: boolean,
    ) {
      if (batch.blocks.length === 0) {
        return translatedCountSeed;
      }

      const screenLabel = formatScreenLabel(batch.screenIndex);
      let translatedCount = translatedCountSeed;
      let completedCount = 0;
      let fastLaneCompletedCount = 0;
      const pendingBlocks = batch.blocks.slice(
        0,
        Math.min(batch.blocks.length, FIRST_SCREEN_PENDING_PLACEHOLDER_COUNT),
      );
      const fastLaneBlocks = batch.blocks.slice(
        0,
        Math.min(batch.blocks.length, FIRST_SCREEN_FAST_LANE_COUNT),
      );
      const regularBlocks = batch.blocks.slice(fastLaneBlocks.length);

      if (pendingBlocks.length > 0) {
        renderTranslations(
          pendingBlocks.map((block) => toPendingTranslation(block)),
          blockMap,
          settings,
        );
        setOriginalVisibility(showOriginal);
        await waitForPaint();
      }

      const translateBlockGroup = async (
        blocks: ExtractedPageBlocks,
        concurrency: number,
        phase: 'fast-lane' | 'normal',
      ) => {
        if (blocks.length === 0) {
          return;
        }

        const updateProgressOverlay = () => {
          if (options.silent) {
            return;
          }

          const isScreenDone = completedCount === batch.blocks.length;
          const isAllDone = isLastScreen && isScreenDone;
          const isFastLaneRunning = phase === 'fast-lane' && fastLaneCompletedCount < fastLaneBlocks.length;
          setOverlayContent(
            isAllDone
              ? '页面翻译完成'
              : isScreenDone
                ? `${screenLabel}译文已显示`
                : isFastLaneRunning
                  ? `${screenLabel}极速通道`
                  : `${screenLabel}逐段翻译中`,
            isAllDone
              ? `累计成功显示 ${translatedCount} / ${totalCount} 个段落。`
              : isScreenDone
                ? `${screenLabel}已逐段显示，累计成功显示 ${translatedCount} / ${totalCount} 段，继续下一屏。`
                : isFastLaneRunning
                  ? `开头 ${fastLaneBlocks.length} 段极速并发中（${fastLaneCompletedCount}/${fastLaneBlocks.length}），累计 ${translatedCount} 段。`
                  : `${screenLabel}已显示 ${completedCount}/${batch.blocks.length} 段，累计 ${translatedCount} 段。`,
            'success',
          );
        };

        const handleBlockResponse = async (
          block: ExtractedPageBlocks[number],
          response: TranslateBlocksResponse,
        ) => {
          completedCount += 1;

          if (phase === 'fast-lane') {
            fastLaneCompletedCount += 1;
          }

          if (!response.ok) {
            renderTranslations(toErrorTranslations([block], response.message), blockMap, settings);
            setOriginalVisibility(showOriginal);
            await waitForPaint();
            if (!options.silent) {
              setOverlayContent(`${screenLabel}翻译失败`, response.message, 'error');
            }
            return;
          }

          if (response.translations.length === 0) {
            renderTranslations(toErrorTranslations([block], '模型返回为空，请重试。'), blockMap, settings);
            setOriginalVisibility(showOriginal);
            await waitForPaint();
            updateProgressOverlay();
            return;
          }

          translatedCount += response.translations.length;
          renderTranslations(response.translations, blockMap, settings);
          setOriginalVisibility(showOriginal);
          hasActiveTranslations = true;
          await waitForPaint();
          updateProgressOverlay();
        };

        if (phase === 'fast-lane') {
          const orderedPendingResponses = blocks.map((block) =>
            requestTranslations([block]).catch((error) => toFailedTranslateBlocksResponse(error)),
          );
          const skippedIndexes = new Set<number>();

          for (let index = 0; index < orderedPendingResponses.length; index += 1) {
            if (runId !== activeRunId) {
              return;
            }

            let response: TranslateBlocksResponse | null = null;

            try {
              response = await withTimeout(
                orderedPendingResponses[index],
                FIRST_SCREEN_FAST_LANE_WAIT_MS,
                FAST_LANE_WAIT_TIMEOUT_MARKER,
              );
            } catch (error) {
              const isFastLaneWaitTimeout =
                error instanceof Error && error.message === FAST_LANE_WAIT_TIMEOUT_MARKER;

              if (isFastLaneWaitTimeout) {
                skippedIndexes.add(index);
                continue;
              }

              response = toFailedTranslateBlocksResponse(error);
            }

            if (runId !== activeRunId) {
              return;
            }

            if (response) {
              await handleBlockResponse(blocks[index], response);
            }
          }

          if (runId !== activeRunId) {
            return;
          }

          for (const index of skippedIndexes) {
            void orderedPendingResponses[index].then(async (response) => {
              if (runId !== activeRunId) {
                return;
              }

              await handleBlockResponse(blocks[index], response);
            });
          }

          return;
        }

        await mapWithConcurrency(
          blocks,
          Math.max(1, concurrency),
          async (block) => {
            if (runId !== activeRunId) {
              return;
            }

            const response = await requestTranslations([block]).catch((error) =>
              toFailedTranslateBlocksResponse(error),
            );

            if (runId !== activeRunId) {
              return;
            }

            await handleBlockResponse(block, response);
          },
        );
      };

      await translateBlockGroup(fastLaneBlocks, FIRST_SCREEN_FAST_LANE_CONCURRENCY, 'fast-lane');

      if (runId !== activeRunId) {
        return translatedCount;
      }

      await translateBlockGroup(regularBlocks, FIRST_SCREEN_PARAGRAPH_CONCURRENCY, 'normal');

      return translatedCount;
    }

    async function translateSecondScreenWithFastLane(
      runId: number,
      batch: { screenIndex: number; blocks: ExtractedPageBlocks },
      totalCount: number,
      settings: Awaited<ReturnType<typeof getSettings>>,
      options: TranslationOptions,
      translatedCountSeed: number,
      isLastScreen: boolean,
    ) {
      if (batch.blocks.length === 0) {
        return translatedCountSeed;
      }

      const screenLabel = formatScreenLabel(batch.screenIndex);
      let translatedCount = translatedCountSeed;
      let completedCount = 0;
      let fastLaneCompletedCount = 0;
      const fastLaneBlocks = batch.blocks.slice(0, Math.min(batch.blocks.length, SECOND_SCREEN_FAST_LANE_COUNT));
      const regularBlocks = batch.blocks.slice(fastLaneBlocks.length);

      const applyResponse = async (
        block: ExtractedPageBlocks[number],
        response: TranslateBlocksResponse,
        phase: 'fast-lane' | 'normal',
      ) => {
        completedCount += 1;

        if (phase === 'fast-lane') {
          fastLaneCompletedCount += 1;
        }

        if (!response.ok) {
          renderTranslations(toErrorTranslations([block], response.message), blockMap, settings);
          setOriginalVisibility(showOriginal);
          await waitForPaint();
          if (!options.silent) {
            setOverlayContent(`${screenLabel}翻译失败`, response.message, 'error');
          }
          return;
        }

        if (response.translations.length === 0) {
          renderTranslations(toErrorTranslations([block], '模型返回为空，请重试。'), blockMap, settings);
          setOriginalVisibility(showOriginal);
          await waitForPaint();
          return;
        }

        translatedCount += response.translations.length;
        renderTranslations(response.translations, blockMap, settings);
        setOriginalVisibility(showOriginal);
        hasActiveTranslations = true;
        await waitForPaint();

        if (!options.silent) {
          const isScreenDone = completedCount === batch.blocks.length;
          const isAllDone = isLastScreen && isScreenDone;
          const isFastLaneRunning =
            phase === 'fast-lane' && fastLaneCompletedCount < fastLaneBlocks.length;
          setOverlayContent(
            isAllDone
              ? '页面翻译完成'
              : isScreenDone
                ? `${screenLabel}译文已显示`
                : isFastLaneRunning
                  ? `${screenLabel}极速通道`
                  : `${screenLabel}翻译中`,
            isAllDone
              ? `累计成功显示 ${translatedCount} / ${totalCount} 个段落。`
              : isScreenDone
                ? `已完成${screenLabel}，累计成功显示 ${translatedCount} / ${totalCount} 段，继续下一屏。`
                : isFastLaneRunning
                  ? `${screenLabel}开头 ${fastLaneBlocks.length} 段加速处理中（${fastLaneCompletedCount}/${fastLaneBlocks.length}）。`
                  : `${screenLabel}翻译中，累计成功显示 ${translatedCount} / ${totalCount} 段。`,
            'success',
          );
        }
      };

      const fastLaneResponses = fastLaneBlocks.map((block) =>
        requestTranslations([block]).catch((error) => toFailedTranslateBlocksResponse(error)),
      );
      const skippedIndexes = new Set<number>();

      for (let index = 0; index < fastLaneResponses.length; index += 1) {
        if (runId !== activeRunId) {
          return translatedCount;
        }

        let response: TranslateBlocksResponse | null = null;

        try {
          response = await withTimeout(
            fastLaneResponses[index],
            SECOND_SCREEN_FAST_LANE_WAIT_MS,
            SECOND_SCREEN_FAST_LANE_TIMEOUT_MARKER,
          );
        } catch (error) {
          const isFastLaneWaitTimeout =
            error instanceof Error && error.message === SECOND_SCREEN_FAST_LANE_TIMEOUT_MARKER;

          if (isFastLaneWaitTimeout) {
            skippedIndexes.add(index);
            continue;
          }

          response = toFailedTranslateBlocksResponse(error);
        }

        if (runId !== activeRunId) {
          return translatedCount;
        }

        if (response) {
          await applyResponse(fastLaneBlocks[index], response, 'fast-lane');
        }
      }

      for (const index of skippedIndexes) {
        void fastLaneResponses[index].then(async (response) => {
          if (runId !== activeRunId) {
            return;
          }

          await applyResponse(fastLaneBlocks[index], response, 'fast-lane');
        });
      }

      if (runId !== activeRunId || regularBlocks.length === 0) {
        return translatedCount;
      }

      return translateScreenInOrder(
        runId,
        {
          screenIndex: batch.screenIndex,
          blocks: regularBlocks,
        },
        totalCount,
        settings,
        options,
        translatedCount,
        isLastScreen,
      );
    }

    async function translateDeferredBlocks(
      runId: number,
      screenBatches: Array<{ screenIndex: number; blocks: ExtractedPageBlocks }>,
      totalCount: number,
      settings: Awaited<ReturnType<typeof getSettings>>,
      options: TranslationOptions,
      translatedCountSeed = 0,
    ) {
      if (screenBatches.length === 0) {
        return;
      }

      try {
        let translatedCount = translatedCountSeed;

        for (let index = 0; index < screenBatches.length; index += 1) {
          if (runId !== activeRunId) {
            return;
          }

          const batch = screenBatches[index];
          const isLastScreen = index === screenBatches.length - 1;
          const isSecondScreen = batch.screenIndex === 1;

          translatedCount = isSecondScreen
            ? await translateSecondScreenWithFastLane(
                runId,
                batch,
                totalCount,
                settings,
                options,
                translatedCount,
                isLastScreen,
              )
            : await translateScreenInOrder(
                runId,
                batch,
                totalCount,
                settings,
                options,
                translatedCount,
                isLastScreen,
              );
        }
      } catch (error) {
        if (runId !== activeRunId) {
          return;
        }

        if (!options.silent) {
          setOverlayContent(
            '首批译文已显示',
            error instanceof Error ? error.message : '剩余段落翻译失败。',
            'error',
          );
        }
      } finally {
        if (runId === activeRunId) {
          isFinishingTranslation = false;
        }
      }
    }

    function ensureSelectionPanel() {
      let host = document.getElementById(SELECTION_PANEL_ID);

      if (host) {
        return host;
      }

      host = document.createElement('div');
      host.id = SELECTION_PANEL_ID;
      host.style.position = 'fixed';
      host.style.zIndex = '2147483647';

      const shadow = host.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = `
        .panel {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-family: Inter, "PingFang SC", "Noto Sans SC", system-ui, sans-serif;
        }
        .trigger {
          appearance: none;
          border: 1px solid rgba(153, 219, 205, 0.86);
          border-radius: 999px;
          width: 28px;
          height: 28px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(150deg, rgba(255,255,255,0.98), rgba(240,255,251,0.96));
          box-shadow: 0 6px 14px rgba(62,121,131,0.14);
          color: #2f8f86;
          cursor: pointer;
          backdrop-filter: blur(8px);
          transition: transform 140ms ease, box-shadow 140ms ease, border-color 140ms ease;
        }
        .trigger:hover {
          transform: translateY(-1px);
          border-color: rgba(128, 204, 189, 0.96);
          box-shadow: 0 8px 18px rgba(62,121,131,0.18);
        }
        .trigger:active {
          transform: translateY(0);
        }
        .trigger svg {
          width: 13px;
          height: 13px;
          display: block;
        }
        .tooltip {
          position: absolute;
          left: 50%;
          top: 32px;
          transform: translateX(-50%);
          padding: 3px 6px;
          border-radius: 999px;
          border: 1px solid rgba(191, 224, 224, 0.9);
          background: rgba(255, 255, 255, 0.96);
          color: #4d6f75;
          font-size: 10px;
          line-height: 1.3;
          white-space: nowrap;
          opacity: 0;
          pointer-events: none;
          transition: opacity 120ms ease;
          box-shadow: 0 6px 14px rgba(62,121,131,0.12);
        }
        .panel:hover .tooltip {
          opacity: 1;
        }
      `;
      const wrapper = document.createElement('div');
      wrapper.className = 'panel';
      wrapper.innerHTML = `
        <button type="button" class="trigger" data-action="translate-selection" aria-label="翻译选中内容">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M5.8 7.2h7M5.8 11h5.2M5.8 14.8h3.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M15.1 7.9l.9 1.9 1.9.9-1.9.9-.9 1.9-.9-1.9-1.9-.9 1.9-.9.9-1.9z" fill="currentColor"/>
          </svg>
        </button>
        <div class="tooltip">翻译</div>
      `;
      shadow.append(style, wrapper);

      shadow.addEventListener('mousedown', (event) => {
        event.preventDefault();
      });

      shadow.addEventListener('click', (event) => {
        const actionNode = (event.target as HTMLElement | null)?.closest<HTMLElement>(
          '[data-action="translate-selection"]',
        );

        if (!actionNode) {
          return;
        }

        void translateSelection(lastSelectionText);
        removeSelectionPanel();
      });

      document.documentElement.appendChild(host);
      return host;
    }

    function updateSelectionPanel() {
      const text = readSelectionText();
      const rect = getSelectionRect();

      if (!text || !rect) {
        lastSelectionText = '';
        lastSelectionSegments = [];
        removeSelectionPanel();
        return;
      }

      lastSelectionSegments = getSelectionSegments();
      lastSelectionText = lastSelectionSegments.map((item) => item.text).join('\n\n') || text;
      const host = ensureSelectionPanel();
      host.style.left = `${clamp(rect.left + rect.width / 2 - 14, 10, window.innerWidth - 38)}px`;
      host.style.top = `${clamp(rect.bottom + 6, 10, window.innerHeight - 44)}px`;
    }

    async function startPageTranslation(
      options: TranslationOptions = {},
    ): Promise<StartPageTranslationResponse> {
      if (!options.silent) {
        // Manual translation should resume auto behavior for the current page.
        isAutoTranslatePausedForPage = false;
      }

      if (isTranslating) {
        return {
          ok: false,
          message: '当前页面正在翻译中，请稍候。',
        };
      }

      const settings = await getSettings();
      currentSettings = settings;

      if (!isModelConfigured(settings.customEngine)) {
        if (!options.silent) {
          setOverlayContent(
            '请先配置模型',
            '先到插件设置页选择模型服务并填写 API Key，保存后再回来翻译当前页面。',
            'error',
          );
        }
        return {
          ok: false,
          message: '请先在设置页完成模型配置。',
        };
      }

      const extractedBlocks = extractPageBlocks();
      const runId = activeRunId + 1;
      activeRunId = runId;
      blockMap = new Map(extractedBlocks.map((block) => [block.id, block.element]));

      if (extractedBlocks.length === 0) {
        if (!options.silent) {
          setOverlayContent('没有找到可翻译段落', '当前页面没有识别到适合翻译的正文内容。');
        }

        hasActiveTranslations = false;
        showOriginal = settings.ui.showOriginal;
        return {
          ok: false,
          message: '当前页面没有可翻译段落。',
          blockCount: 0,
        };
      }

      const screenBatches = splitDeferredByScreen(extractedBlocks);
      const orderedScreenBatches =
        screenBatches.length > 0
          ? screenBatches
          : [{ screenIndex: 0, blocks: extractedBlocks }];
      const [firstScreenBatch, ...remainingScreenBatches] = orderedScreenBatches;
      const firstScreenLabel = formatScreenLabel(firstScreenBatch.screenIndex);
      isTranslating = true;
      isFinishingTranslation = false;

      if (!options.silent) {
        setOverlayContent(
          '正在翻译页面',
          `已识别 ${extractedBlocks.length} 个段落，先按顺序优先显示${firstScreenLabel}，再继续下一屏。`,
        );
      }

      try {
        clearTranslations();
        showOriginal = settings.ui.showOriginal;
        hasActiveTranslations = false;
        const translatedCount = await translateFirstScreenParagraphByParagraph(
          runId,
          firstScreenBatch,
          extractedBlocks.length,
          settings,
          options,
          0,
          remainingScreenBatches.length === 0,
        );

        if (translatedCount === 0) {
          hasActiveTranslations = false;
          return {
            ok: false,
            message: `${firstScreenLabel}翻译失败，请检查模型配置或网络状态后重试。`,
            blockCount: extractedBlocks.length,
          };
        }

        await markPageTranslated(window.location.href);

        if (remainingScreenBatches.length > 0) {
          isFinishingTranslation = true;
          void translateDeferredBlocks(
            runId,
            remainingScreenBatches,
            extractedBlocks.length,
            settings,
            options,
            translatedCount,
          );
        }

        return {
          ok: true,
          message:
            remainingScreenBatches.length > 0
              ? `${firstScreenLabel}已优先按顺序翻译并显示，后续内容正在继续处理。`
              : '页面翻译完成。',
          blockCount: extractedBlocks.length,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : '页面翻译时发生未知错误。';

        if (!options.silent) {
          setOverlayContent('翻译失败', message, 'error');
        }

        hasActiveTranslations = false;
        return {
          ok: false,
          message,
          blockCount: extractedBlocks.length,
        };
      } finally {
        isTranslating = false;
      }
    }

    async function translateSelection(text: string): Promise<TranslateSelectionResponse> {
      const normalizedText = text.trim();

      if (!normalizedText) {
        return {
          ok: false,
          message: '请先选中一段英文内容。',
        };
      }

      const settings = currentSettings ?? (await getSettings());
      currentSettings = settings;
      removePendingSelectionTranslations();
      const runId = activeSelectionRunId + 1;
      activeSelectionRunId = runId;
      canceledSelectionAnchorsByRun.clear();
      const normalizedSelectionText = normalizeWhitespace(normalizedText);
      const preparedSegments = lastSelectionSegments
        .map((item) => ({
          anchor: item.anchor ?? null,
          text: normalizeWhitespace(item.text),
        }))
        .filter((item) => item.text.length > 0);
      const canUseSegmentedSelection =
        preparedSegments.length > 1 ||
        (preparedSegments.length === 1 &&
          normalizeWhitespace(preparedSegments[0].text) === normalizedSelectionText);
      const segments = canUseSegmentedSelection
        ? preparedSegments
        : [{ anchor: null, text: normalizedText }];

      const failedSegments: Array<{ index: number; message: string }> = [];
      let successCount = 0;

      segments.forEach((segment, index) => {
        renderSelectionTranslation(
          segment.anchor ?? null,
          `选中文本译文 ${segments.length > 1 ? `(${index + 1}/${segments.length})` : ''}`,
          '正在翻译中…',
          'neutral',
          settings,
          {
            runId,
            state: 'pending',
          },
        );
      });

      await mapWithConcurrency(
        segments,
        SELECTION_TRANSLATION_CONCURRENCY,
        async (segment, index) => {
          if (runId !== activeSelectionRunId || isSelectionSegmentCanceled(runId, segment.anchor ?? null)) {
            return;
          }

          const requestText = segment.text.trim();

          if (!requestText) {
            successCount += 1;
            renderSelectionTranslation(
              segment.anchor ?? null,
              `选中文本译文 ${segments.length > 1 ? `(${index + 1}/${segments.length})` : ''}`,
              '（该段未提取到可翻译文本）',
              'success',
              settings,
              {
                runId,
                state: 'success',
              },
            );
            return;
          }

          let response: TranslateSelectionResponse;

          try {
            response = (await withTimeout(
              chrome.runtime.sendMessage({
                type: MESSAGE_TYPES.translateSelection,
                payload: {
                  text: requestText,
                },
              }) as Promise<TranslateSelectionResponse>,
              SELECTION_TRANSLATION_TIMEOUT_MS,
              `选中段落翻译超时（>${SELECTION_TRANSLATION_TIMEOUT_MS}ms）`,
            )) as TranslateSelectionResponse;
          } catch (error) {
            response = {
              ok: false,
              message: error instanceof Error ? error.message : '选中段落翻译失败。',
            };
          }

          if (runId !== activeSelectionRunId || isSelectionSegmentCanceled(runId, segment.anchor ?? null)) {
            return;
          }

          if (!response.ok || !response.translatedText) {
            failedSegments.push({ index: index + 1, message: response.message });
            renderSelectionTranslation(
              segment.anchor ?? null,
              `选中文本翻译失败 ${segments.length > 1 ? `(${index + 1}/${segments.length})` : ''}`,
              response.message,
              'error',
              settings,
              {
                runId,
                state: 'error',
              },
            );
            return;
          }

          successCount += 1;
          renderSelectionTranslation(
            segment.anchor ?? null,
            `选中文本译文 ${segments.length > 1 ? `(${index + 1}/${segments.length})` : ''}`,
            response.translatedText,
            'success',
            settings,
            {
              runId,
              state: 'success',
            },
          );
        },
      );

      if (runId !== activeSelectionRunId) {
        return {
          ok: false,
          message: '选中文本翻译已取消。',
        };
      }

      const canceledCount = canceledSelectionAnchorsByRun.get(runId)?.size ?? 0;
      canceledSelectionAnchorsByRun.delete(runId);

      if (failedSegments.length === 0) {
        return {
          ok: true,
          message:
            canceledCount > 0
              ? `已完成 ${successCount} 段，取消 ${canceledCount} 段。`
              : segments.length > 1
                ? `已完成 ${successCount} 段选中文本翻译。`
                : '选中文本翻译完成。',
        };
      }

      return {
        ok: false,
        message:
          failedSegments.length === segments.length
            ? failedSegments.map((item) => `第 ${item.index} 段：${item.message}`).join('\n')
            : `部分段落翻译失败：${failedSegments
                .map((item) => `第 ${item.index} 段`)
                .join('、')}`,
      };
    }

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      const run = async () => {
        switch (message?.type) {
          case MESSAGE_TYPES.getPageState: {
            const response: GetPageStateResponse = {
              pageUrl: window.location.href,
              hostname: window.location.hostname,
              blockCount: extractPageBlocks().length,
              translatedCount: document.querySelectorAll('[data-bt-translation]').length,
              selectionTranslatedCount: document.querySelectorAll('[data-bt-selection-translation]').length,
              isTranslating: isTranslating || isFinishingTranslation,
            };
            sendResponse(response);
            break;
          }
          case MESSAGE_TYPES.startPageTranslation: {
            sendResponse(await startPageTranslation());
            break;
          }
          case MESSAGE_TYPES.clearPageTranslation: {
            clearPageTranslationState();
            removeOverlay();
            isTranslating = false;
            isFinishingTranslation = false;
            // Avoid immediate re-translate loops after manual clear.
            isAutoTranslatePausedForPage = true;
            sendResponse({
              ok: true,
              message: '已清除当前页面译文。',
            } satisfies StartPageTranslationResponse);
            break;
          }
          case MESSAGE_TYPES.translateSelectionFromContext: {
            sendResponse(await translateSelection(message.payload?.text ?? ''));
            break;
          }
          default:
            sendResponse({
              ok: false,
              message: '未识别的内容脚本消息。',
            });
        }
      };

      void run();
      return true;
    });

    document.addEventListener('selectionchange', () => {
      window.setTimeout(updateSelectionPanel, 0);
    });

    document.addEventListener('mousedown', (event) => {
      const target = event.target as HTMLElement | null;

      if (!target?.closest(`#${SELECTION_PANEL_ID}`)) {
        window.setTimeout(updateSelectionPanel, 0);
      }
    });

    observePageChanges(() => {
      const currentUrl = window.location.href;

      if (currentUrl !== lastPageUrl) {
        lastPageUrl = currentUrl;
        isAutoTranslatePausedForPage = false;
        clearPageTranslationState();
        removeSelectionPanel();
        hideOverlay();
        lastSelectionSegments = [];
        void hasPageTranslationRecord(window.location.href).then(async (hasRecord) => {
          if (!isAutoTranslatePausedForPage && hasRecord) {
            await startPageTranslation({ silent: true });
          }
        });
        return;
      }
    });

    void (async () => {
      const hasRecord = await hasPageTranslationRecord(window.location.href);

      if (!isAutoTranslatePausedForPage && hasRecord) {
        await startPageTranslation({ silent: true });
      }
    })();
  },
});

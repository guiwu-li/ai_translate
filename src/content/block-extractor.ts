import { hashString } from '../shared/hash';
import { normalizeWhitespace } from '../shared/language';
import type { PageBlock } from '../shared/types';
import { scanCandidateElements } from './dom-scanner';

export type ExtractedPageBlock = PageBlock & {
  element: HTMLElement;
  inViewport: boolean;
  distanceFromViewport: number;
  containerScore: number;
};

const CONTAINER_SELECTORS = [
  'article',
  'main',
  '[role="main"]',
  '.article',
  '.article-content',
  '.post',
  '.post-content',
  '.entry-content',
  '.content',
  '.markdown',
  '.prose',
] as const;
const MAX_OUTPUT_BLOCKS = 420;

function getDomPath(element: HTMLElement) {
  const segments: string[] = [];
  let current: HTMLElement | null = element;

  while (current && current !== document.body) {
    const parent = current.parentElement;
    const siblings = parent
      ? Array.from(parent.children).filter((child) => child.tagName === current?.tagName)
      : [];
    const index = siblings.indexOf(current);
    segments.unshift(`${current.tagName.toLowerCase()}:${Math.max(index, 0)}`);
    current = parent;
  }

  return segments.join('>');
}

function getPreferredContainer(element: HTMLElement) {
  return (
    element.closest<HTMLElement>(CONTAINER_SELECTORS.join(',')) ??
    element.parentElement ??
    document.body ??
    element
  );
}

function isInViewport(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  return rect.bottom >= 0 && rect.top <= window.innerHeight;
}

function getDistanceFromViewport(element: HTMLElement) {
  const rect = element.getBoundingClientRect();

  if (rect.bottom < 0) {
    return Math.abs(rect.bottom);
  }

  if (rect.top > window.innerHeight) {
    return rect.top - window.innerHeight;
  }

  return 0;
}

export function extractPageBlocks(root: Document | HTMLElement = document): ExtractedPageBlock[] {
  const pageUrl = window.location.href;
  const candidates = scanCandidateElements(root);
  const containerStats = new Map<
    HTMLElement,
    {
      textLength: number;
      blockCount: number;
      linkTextLength: number;
      headingCount: number;
      semanticBonus: number;
    }
  >();

  for (const element of candidates) {
    const container = getPreferredContainer(element);
    const textLength = normalizeWhitespace(element.innerText || element.textContent || '').length;
    const current = containerStats.get(container) ?? {
      textLength: 0,
      blockCount: 0,
      linkTextLength: 0,
      headingCount: 0,
      semanticBonus: 0,
    };

    current.textLength += textLength;
    current.blockCount += 1;
    current.linkTextLength += Array.from(element.querySelectorAll('a')).reduce(
      (sum, link) => sum + normalizeWhitespace(link.textContent || '').length,
      0,
    );
    current.headingCount += /^H[1-4]$/.test(element.tagName) ? 1 : 0;
    current.semanticBonus += element.closest('article, main, [role="main"]') ? 2 : 0;
    containerStats.set(container, current);
  }

  const scoredContainers = new Map<HTMLElement, number>();
  let maxContainerScore = 0;

  for (const [container, stats] of containerStats) {
    const linkDensity = stats.textLength > 0 ? stats.linkTextLength / stats.textLength : 0;
    const score =
      stats.textLength / 160 +
      stats.blockCount * 1.8 +
      stats.headingCount * 1.5 +
      stats.semanticBonus -
      linkDensity * 12;

    scoredContainers.set(container, score);
    maxContainerScore = Math.max(maxContainerScore, score);
  }

  const extracted = candidates.flatMap((element) => {
    const sourceText = normalizeWhitespace(element.innerText || element.textContent || '');
    const domPath = getDomPath(element);
    const id = hashString([pageUrl, domPath, sourceText].join('|'));
    const container = getPreferredContainer(element);
    const containerScore = scoredContainers.get(container) ?? 0;
    const keepThreshold = Math.max(4, maxContainerScore * 0.42);

    if (containerScore < keepThreshold) {
      return [];
    }

    return [{
      id,
      pageUrl,
      tagName: element.tagName.toLowerCase(),
      domPath,
      sourceText,
      language: 'auto',
      visible: true,
      element,
      inViewport: isInViewport(element),
      distanceFromViewport: getDistanceFromViewport(element),
      containerScore,
    }];
  });

  return extracted
    .sort((left, right) => {
      const topDelta =
        left.element.getBoundingClientRect().top - right.element.getBoundingClientRect().top;

      if (topDelta !== 0) {
        return topDelta;
      }

      return right.containerScore - left.containerScore;
    })
    .slice(0, MAX_OUTPUT_BLOCKS);
}

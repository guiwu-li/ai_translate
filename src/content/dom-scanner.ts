import { SKIPPED_TAGS, TRANSFORMABLE_SELECTORS } from '../shared/constants';
import { isProbablyTranslatable, normalizeWhitespace } from '../shared/language';

const PRIMARY_CONTAINER_SELECTORS = ['article', 'main', '[role="main"]'] as const;
const MAX_CANDIDATES = 900;

function isElementVisible(element: HTMLElement) {
  const style = window.getComputedStyle(element);
  const rect = element.getBoundingClientRect();

  return (
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    rect.width > 0 &&
    rect.height > 0
  );
}

function shouldSkipElement(element: HTMLElement) {
  if (SKIPPED_TAGS.has(element.tagName)) {
    return true;
  }

  return Boolean(element.closest('pre, code, nav, footer, aside, form, [contenteditable="true"]'));
}

function isMeaningfulText(text: string) {
  return text.length >= 20 && isProbablyTranslatable(text);
}

function getLinkDensity(element: HTMLElement, textLength: number) {
  if (textLength <= 0) {
    return 0;
  }

  const linkTextLength = Array.from(element.querySelectorAll('a')).reduce(
    (sum, link) => sum + normalizeWhitespace(link.textContent || '').length,
    0,
  );
  return linkTextLength / textLength;
}

function pickPrimaryRoot(root: Document | HTMLElement) {
  if (!(root instanceof Document)) {
    return root;
  }

  const candidates = Array.from(
    root.querySelectorAll<HTMLElement>(PRIMARY_CONTAINER_SELECTORS.join(',')),
  ).filter((element) => isElementVisible(element));

  if (candidates.length === 0) {
    return root;
  }

  const best = candidates
    .map((element) => ({
      element,
      score: normalizeWhitespace(element.innerText || element.textContent || '').length,
    }))
    .sort((left, right) => right.score - left.score)[0];

  return best && best.score >= 480 ? best.element : root;
}

export function scanCandidateElements(root: Document | HTMLElement = document) {
  const scanRoot = pickPrimaryRoot(root);
  const elements = Array.from(
    scanRoot.querySelectorAll<HTMLElement>(TRANSFORMABLE_SELECTORS.join(',')),
  );
  const filtered = elements.filter((element) => {
    if (shouldSkipElement(element) || !isElementVisible(element)) {
      return false;
    }

    const text = normalizeWhitespace(element.innerText || element.textContent || '');

    if (!isMeaningfulText(text)) {
      return false;
    }

    return getLinkDensity(element, text.length) <= 0.58;
  });

  return filtered
    .sort(
      (left, right) =>
        left.getBoundingClientRect().top - right.getBoundingClientRect().top,
    )
    .slice(0, MAX_CANDIDATES);
}

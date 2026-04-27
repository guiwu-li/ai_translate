import { normalizeWhitespace } from '../shared/language';

export function readSelectionText() {
  return normalizeWhitespace(window.getSelection()?.toString() ?? '');
}

export function getSelectionRect(): DOMRect | null {
  const selection = window.getSelection();

  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }

  const rect = selection.getRangeAt(0).getBoundingClientRect();

  if (!rect || (rect.width === 0 && rect.height === 0)) {
    return null;
  }

  return rect;
}

export function isProbablyEnglish(text: string): boolean {
  const normalized = text.trim();

  if (!normalized) {
    return false;
  }

  const letters = normalized.match(/[A-Za-z]/g)?.length ?? 0;
  const cjk = normalized.match(/[\u4E00-\u9FFF]/g)?.length ?? 0;

  if (letters === 0) {
    return false;
  }

  return letters >= cjk * 2;
}

export function isProbablyTranslatable(text: string): boolean {
  const normalized = text.trim();

  if (!normalized) {
    return false;
  }

  const letters = normalized.match(/\p{L}/gu)?.length ?? 0;
  const digits = normalized.match(/\d/g)?.length ?? 0;
  const nonWordSymbols = normalized.match(/[^\p{L}\d\s]/gu)?.length ?? 0;
  const meaningfulLength = letters + digits;

  if (meaningfulLength < 8) {
    return false;
  }

  if (letters === 0) {
    return false;
  }

  // Exclude blocks that are mostly symbols.
  return nonWordSymbols <= normalized.length * 0.55;
}

export function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

import { SOURCE_ATTR, TRANSLATION_ATTR } from '../shared/constants';
import type { AppSettings, TranslationResult } from '../shared/types';

export function clearTranslations(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>(`[${TRANSLATION_ATTR}]`).forEach((node) => node.remove());
  root.querySelectorAll<HTMLElement>(`[${SOURCE_ATTR}]`).forEach((node) => {
    const originalDisplay = node.dataset.btOriginalDisplay;
    node.style.display = originalDisplay && originalDisplay !== '__empty__' ? originalDisplay : '';
    delete node.dataset.btOriginalDisplay;
    node.removeAttribute(SOURCE_ATTR);
  });
}

export function renderTranslations(
  translations: TranslationResult[],
  blockMap: Map<string, HTMLElement>,
  settings: AppSettings,
) {
  const applyCardStyles = (
    node: HTMLElement,
    sourceElement: HTMLElement,
    translation: TranslationResult,
    state: 'pending' | 'success' | 'error',
  ) => {
    const labelNode = node.querySelector<HTMLElement>('[data-role="label"]');
    const bodyNode = node.querySelector<HTMLElement>('[data-role="body"]');
    const actionNode = node.querySelector<HTMLButtonElement>('[data-role="action"]');

    if (!labelNode || !bodyNode || !actionNode) {
      return;
    }

    node.style.borderLeftColor =
      state === 'error'
        ? 'rgba(220,124,82,0.7)'
        : state === 'pending'
          ? 'rgba(231,181,143,0.75)'
          : 'rgba(61, 170, 162, 0.32)';

    labelNode.textContent =
      state === 'error' ? '翻译失败' : state === 'pending' ? '翻译中' : '网页译文';
    bodyNode.textContent =
      state === 'error'
        ? translation.errorMessage || '该段翻译失败，请稍后重试。'
        : translation.translatedText;
    bodyNode.style.fontSize = `${settings.ui.translationFontSize}px`;
    bodyNode.style.lineHeight = `${settings.ui.translationLineHeight}`;
    bodyNode.style.color =
      state === 'error' ? '#9c4f1b' : state === 'pending' ? '#7f6c46' : settings.ui.translationColor;
    actionNode.textContent = state === 'pending' ? '取消' : '移除';
    actionNode.onclick = () => {
      node.remove();
      sourceElement.style.display =
        sourceElement.dataset.btOriginalDisplay && sourceElement.dataset.btOriginalDisplay !== '__empty__'
          ? sourceElement.dataset.btOriginalDisplay
          : '';
      delete sourceElement.dataset.btOriginalDisplay;
      sourceElement.removeAttribute(SOURCE_ATTR);
    };
  };

  translations.forEach((translation) => {
    const sourceElement = blockMap.get(translation.blockId);

    if (!sourceElement) {
      return;
    }

    sourceElement.setAttribute(SOURCE_ATTR, translation.blockId);
    sourceElement.dataset.btOriginalDisplay = sourceElement.style.display || '__empty__';

    const existing = sourceElement.parentElement?.querySelector<HTMLElement>(
      `[${TRANSLATION_ATTR}="${translation.blockId}"]`,
    );

    if (existing) {
      const state =
        translation.status === 'error'
          ? 'error'
          : translation.translatedText.trim() === '正在翻译...'
            ? 'pending'
            : 'success';
      applyCardStyles(existing, sourceElement, translation, state);
      return;
    }

    const translatedNode = document.createElement('div');
    translatedNode.setAttribute(TRANSLATION_ATTR, translation.blockId);
    translatedNode.innerHTML = `
      <div data-role="header" style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 2px;">
        <div data-role="label" style="margin:0;font-size:11px;line-height:1.4;color:#5E7C80;">网页译文</div>
        <button
          type="button"
          data-role="action"
          aria-label="移除该段译文"
          style="appearance:none;border:1px solid rgba(160,214,216,0.9);background:rgba(255,255,255,0.92);color:#426b74;border-radius:999px;font-size:10px;line-height:1;padding:3px 8px;cursor:pointer;"
        >移除</button>
      </div>
      <div data-role="body"></div>
    `;
    translatedNode.style.marginTop = '8px';
    translatedNode.style.padding = '8px 10px 8px 12px';
    translatedNode.style.borderLeft = '3px solid rgba(61, 170, 162, 0.32)';
    translatedNode.style.borderRadius = '0 12px 12px 0';
    translatedNode.style.background = 'linear-gradient(180deg, rgba(246,255,253,0.95), rgba(255,255,255,0.92))';
    translatedNode.style.boxShadow = '0 6px 16px rgba(65, 138, 132, 0.07)';
    translatedNode.style.fontFamily =
      'Inter, "PingFang SC", "Noto Sans SC", system-ui, sans-serif';

    const state =
      translation.status === 'error'
        ? 'error'
        : translation.translatedText.trim() === '正在翻译...'
          ? 'pending'
          : 'success';
    applyCardStyles(translatedNode, sourceElement, translation, state);
    sourceElement.insertAdjacentElement('afterend', translatedNode);
  });
}

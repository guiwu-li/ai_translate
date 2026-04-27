import type { AppSettings } from './types';
import { getDefaultProvider } from './model-presets';
import { DEFAULT_TARGET_LANGUAGE } from './target-languages';

const defaultProvider = getDefaultProvider();

export const APP_NAME = '语桥AI轻译';

export const TRANSLATION_ATTR = 'data-bt-translation';
export const SOURCE_ATTR = 'data-bt-source';
export const SELECTION_TRANSLATION_ATTR = 'data-bt-selection-translation';
export const OVERLAY_HOST_ID = 'bt-overlay-host';
export const SELECTION_PANEL_ID = 'bt-selection-panel';
export const CONTEXT_MENU_TRANSLATE_SELECTION = 'bt-translate-selection';

export const DEFAULT_SETTINGS: AppSettings = {
  autoTranslateSites: [],
  neverTranslateSites: [],
  translation: {
    targetLanguage: DEFAULT_TARGET_LANGUAGE,
    stylePreset: 'faithful',
    terminology: '',
    styleNotes: '',
  },
  ui: {
    showOriginal: true,
    translationFontSize: 15,
    translationLineHeight: 1.8,
    translationColor: '#4C6F73',
  },
  customEngine: {
    providerId: defaultProvider.id,
    baseUrl: defaultProvider.baseUrl,
    apiKey: '',
    model: defaultProvider.models[0]?.id ?? '',
    systemPrompt: '',
    temperature: 0.2,
  },
};

export const TRANSFORMABLE_SELECTORS = [
  'article p',
  'main p',
  'article li',
  'main li',
  'article blockquote',
  'main blockquote',
  'p',
  'li',
  'blockquote',
  'figcaption',
  'h1',
  'h2',
  'h3',
  'h4',
] as const;

export const SKIPPED_TAGS = new Set([
  'PRE',
  'CODE',
  'TEXTAREA',
  'INPUT',
  'BUTTON',
  'NAV',
  'FOOTER',
  'SCRIPT',
  'STYLE',
]);

export const MESSAGE_TYPES = {
  getPageState: 'BT_GET_PAGE_STATE',
  startPageTranslation: 'BT_START_PAGE_TRANSLATION',
  clearPageTranslation: 'BT_CLEAR_PAGE_TRANSLATION',
  translateBlocks: 'BT_TRANSLATE_BLOCKS',
  translateSelection: 'BT_TRANSLATE_SELECTION',
  translateSelectionFromContext: 'BT_TRANSLATE_SELECTION_FROM_CONTEXT',
  testEngine: 'BT_TEST_ENGINE',
} as const;

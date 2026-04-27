export type EngineId = 'custom';

export type SiteRuleMode = 'auto' | 'never' | 'none';

export type TranslationStatus = 'idle' | 'scanning' | 'translating' | 'complete' | 'error';

export type CustomEngineSettings = {
  providerId?: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt?: string;
  temperature?: number;
};

export type AppSettings = {
  autoTranslateSites: string[];
  neverTranslateSites: string[];
  translation: {
    targetLanguage: string;
    stylePreset: 'faithful' | 'natural' | 'concise';
    terminology: string;
    styleNotes: string;
  };
  ui: {
    showOriginal: boolean;
    translationFontSize: number;
    translationLineHeight: number;
    translationColor: string;
  };
  customEngine: CustomEngineSettings;
};

export type PageBlock = {
  id: string;
  pageUrl: string;
  tagName: string;
  domPath: string;
  sourceText: string;
  language: string;
  visible: boolean;
};

export type TranslationResult = {
  blockId: string;
  sourceText: string;
  translatedText: string;
  engine: EngineId;
  cached: boolean;
  status: 'success' | 'error';
  errorMessage?: string;
};

export type ConnectionTestResult = {
  ok: boolean;
  message: string;
};

import type { ConnectionTestResult, PageBlock, TranslationResult } from './types';

export type GetPageStateResponse = {
  pageUrl: string;
  hostname: string;
  blockCount: number;
  translatedCount: number;
  selectionTranslatedCount: number;
  isTranslating: boolean;
};

export type StartPageTranslationResponse = {
  ok: boolean;
  message: string;
  blockCount?: number;
};

export type TranslateBlocksRequest = {
  blocks: PageBlock[];
};

export type TranslateBlocksResponse = {
  ok: boolean;
  message: string;
  translations: TranslationResult[];
};

export type TranslateSelectionRequest = {
  text: string;
};

export type TranslateSelectionResponse = {
  ok: boolean;
  message: string;
  translatedText?: string;
};

export type TestEngineRequest = {
  providerId?: string;
  baseUrl: string;
  apiKey: string;
  model: string;
};

export type TestEngineResponse = ConnectionTestResult;

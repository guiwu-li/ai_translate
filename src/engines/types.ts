import type {
  ConnectionTestResult,
  CustomEngineSettings,
  EngineId,
  PageBlock,
  TranslationResult,
} from '../shared/types';

export type TranslateBlocksInput = {
  blocks: PageBlock[];
};

export type TranslateSelectionInput = {
  text: string;
};

export interface TranslationEngine {
  id: EngineId;
  translateBlocks(input: TranslateBlocksInput): Promise<TranslationResult[]>;
  translateSelection(input: TranslateSelectionInput): Promise<string>;
  testConnection?(): Promise<ConnectionTestResult>;
}

export type EngineContext = {
  customEngine: CustomEngineSettings;
};

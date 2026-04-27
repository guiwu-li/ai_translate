import { CustomOpenAIEngine } from '../engines/custom-openai-engine';
import type { TranslationEngine } from '../engines/types';
import type { AppSettings } from '../shared/types';

export function createEngine(settings: AppSettings): TranslationEngine {
  return new CustomOpenAIEngine(settings.customEngine, settings.translation);
}

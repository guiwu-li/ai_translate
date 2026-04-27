import { DEFAULT_SETTINGS } from '../shared/constants';
import { getProviderById, inferProviderIdFromBaseUrl } from '../shared/model-presets';
import type { AppSettings } from '../shared/types';

const SETTINGS_KEY = 'bt:settings';

function mergeSettings(raw?: Partial<AppSettings>): AppSettings {
  const merged = {
    ...DEFAULT_SETTINGS,
    ...raw,
    translation: {
      ...DEFAULT_SETTINGS.translation,
      ...(raw?.translation ?? {}),
    },
    ui: {
      ...DEFAULT_SETTINGS.ui,
      ...(raw?.ui ?? {}),
    },
    customEngine: {
      ...DEFAULT_SETTINGS.customEngine,
      ...(raw?.customEngine ?? {}),
    },
  };

  const engine = merged.customEngine;
  const rawProviderId = raw?.customEngine?.providerId;
  const inferredProviderId = inferProviderIdFromBaseUrl(engine.baseUrl);

  // Migrate legacy settings:
  // 1) providerId missing but baseUrl indicates a known provider.
  // 2) providerId exists in merged defaults but raw data had no providerId.
  if (!rawProviderId && inferredProviderId) {
    engine.providerId = inferredProviderId;
  }

  // Keep MiniMax legacy migration as a fallback guard.
  if (!engine.providerId && /api\.minimaxi\.com/i.test(engine.baseUrl)) {
    engine.providerId = 'minimax';
  }

  const provider = getProviderById(engine.providerId ?? '');

  if (provider) {
    const modelExists = provider.models.some((item) => item.id === engine.model);

    merged.customEngine = {
      ...engine,
      providerId: provider.id,
      baseUrl: provider.baseUrl,
      model: modelExists ? engine.model : provider.models[0]?.id ?? '',
    };
  }

  return merged;
}

export async function getSettings(): Promise<AppSettings> {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  return mergeSettings(result[SETTINGS_KEY] as Partial<AppSettings> | undefined);
}

export async function saveSettings(settings: AppSettings) {
  await chrome.storage.local.set({
    [SETTINGS_KEY]: settings,
  });
}

export async function updateSettings(partial: Partial<AppSettings>) {
  const current = await getSettings();
  const next = mergeSettings({
    ...current,
    ...partial,
    translation: {
      ...current.translation,
      ...(partial.translation ?? {}),
    },
    ui: {
      ...current.ui,
      ...(partial.ui ?? {}),
    },
    customEngine: {
      ...current.customEngine,
      ...(partial.customEngine ?? {}),
    },
  });

  await saveSettings(next);
  return next;
}

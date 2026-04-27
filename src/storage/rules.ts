import type { SiteRuleMode } from '../shared/types';
import { getSettings, updateSettings } from './settings';

export function normalizeHostname(input: string): string {
  return input.trim().toLowerCase().replace(/^www\./, '');
}

export async function getSiteRule(hostname: string): Promise<SiteRuleMode> {
  const normalized = normalizeHostname(hostname);
  const settings = await getSettings();

  if (settings.neverTranslateSites.includes(normalized)) {
    return 'never';
  }

  if (settings.autoTranslateSites.includes(normalized)) {
    return 'auto';
  }

  return 'none';
}

export async function setSiteRule(hostname: string, mode: SiteRuleMode) {
  const normalized = normalizeHostname(hostname);
  const settings = await getSettings();
  const autoSet = new Set(settings.autoTranslateSites.map(normalizeHostname));
  const neverSet = new Set(settings.neverTranslateSites.map(normalizeHostname));

  autoSet.delete(normalized);
  neverSet.delete(normalized);

  if (mode === 'auto') {
    autoSet.add(normalized);
  }

  if (mode === 'never') {
    neverSet.add(normalized);
  }

  return updateSettings({
    autoTranslateSites: Array.from(autoSet).sort(),
    neverTranslateSites: Array.from(neverSet).sort(),
  });
}


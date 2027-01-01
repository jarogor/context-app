import {
  sanitizeDeclaration,
  UI_SCHEMA_VERSION,
  type UiIntent,
  type UiSpaceDeclaration,
} from '@context/ui-schema';
import { t } from '@context/i18n';
import { basePluginOperation } from '../../shared/base-plugin';

export const SETTINGS_CAPABILITY = 'settings.store@1';

export function versionDiagnostic(version: number): string | null {
  if (version !== UI_SCHEMA_VERSION) {
    return t('app.settings.schemaVersion', { version, supported: UI_SCHEMA_VERSION });
  }
  return null;
}

export interface SettingsUiResponse {
  version: number;
  spaces: UiSpaceDeclaration[];
  error?: string;
}

async function operation<T>(action: string, payload: unknown = {}): Promise<T> {
  return basePluginOperation<T>(SETTINGS_CAPABILITY, action, payload);
}

export interface NormalizedDeclaration {
  declaration: UiSpaceDeclaration | null;
  diagnostics: string[];
}

export function normalizeDeclaration(declaration: UiSpaceDeclaration): NormalizedDeclaration {
  const { declaration: sanitized, diagnostics } = sanitizeDeclaration(declaration);
  return { declaration: sanitized, diagnostics };
}

export async function loadSettingsUi(): Promise<{
  declarations: NormalizedDeclaration[];
  error: string;
}> {
  const response = await operation<SettingsUiResponse>('ui', {});
  const versionError = versionDiagnostic(response.version);
  if (versionError) {
    return { declarations: [], error: versionError };
  }
  const declarations = (response.spaces ?? []).map(normalizeDeclaration);
  return { declarations, error: response.error ?? '' };
}

export async function saveSettingsValues(
  section: string,
  values: Record<string, unknown>,
): Promise<void> {
  await operation('set', { section, values });
}

export async function sendSettingsIntent(
  intent: UiIntent,
): Promise<{ declarations: NormalizedDeclaration[]; error: string }> {
  const response = await operation<SettingsUiResponse>('intent', intent);
  const versionError = versionDiagnostic(response.version);
  if (versionError) {
    return { declarations: [], error: versionError };
  }
  const declarations = (response.spaces ?? []).map(normalizeDeclaration);
  return { declarations, error: response.error ?? '' };
}

export interface SettingsSectionValues {
  section: string;
  values: Record<string, unknown>;
}

export async function saveSettingsSections(
  sections: SettingsSectionValues[],
): Promise<{ declarations: NormalizedDeclaration[]; error: string }> {
  const response = await operation<SettingsUiResponse>('save', { sections });
  const versionError = versionDiagnostic(response.version);
  if (versionError) {
    return { declarations: [], error: versionError };
  }
  const declarations = (response.spaces ?? []).map(normalizeDeclaration);
  return { declarations, error: response.error ?? '' };
}

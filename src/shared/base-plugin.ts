import { invokeCommand } from './app-bridge';

export interface ActiveLibraryInfo {
  provider_name?: string;
  path?: string;
  [key: string]: unknown;
}

export async function basePluginOperation<T>(
  capability: string,
  action: string,
  payload: unknown = {},
): Promise<T> {
  return (await invokeCommand('invoke_base_plugin_operation', {
    capability,
    operation: action,
    payload,
  })) as T;
}

export async function activeLibrary(): Promise<ActiveLibraryInfo | null> {
  const result = (await invokeCommand('active_library', {})) as ActiveLibraryInfo | null;
  return result?.path ? result : null;
}

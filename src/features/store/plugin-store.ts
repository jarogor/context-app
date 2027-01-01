import { invokeCommand } from '../../shared/app-bridge';

export const STORE_CAPABILITY = 'plugin-store@1';

export interface PluginEntry {
  id: string;
  name: string;
  version?: string;
  kind: string;
  description: string;
  enabled: boolean;
  removable: boolean;
  sample?: boolean;
}

export interface Store {
  id: string;
  kind: string;
  title: string;
  location: string;
}

export interface StorePackage {
  name: string;
  version?: string;
  kind?: string;
  description?: string;
  id?: string;
  sha256?: string;
  location: string;
}

export interface PluginUpdate {
  store: string;
  name: string;
  package: StorePackage;
  current_version: string;
}

export interface StoreCatalog {
  plugins: PluginEntry[];
  stores: Store[];
}

async function operation<T>(action: string, payload: unknown = {}): Promise<T> {
  return (await invokeCommand('invoke_base_plugin_operation', {
    capability: STORE_CAPABILITY,
    operation: action,
    payload,
  })) as T;
}

export async function loadStoreCatalog(): Promise<StoreCatalog> {
  const catalog = await operation<{ plugins: PluginEntry[] }>('plugins', {});
  const registry = await operation<{ stores: Store[] }>('stores_list', {});
  return { plugins: catalog.plugins, stores: registry.stores };
}

export async function loadActivationPending(): Promise<boolean> {
  const { pending } = (await invokeCommand('plugin_activation_pending', {})) as {
    pending: boolean;
  };
  return pending;
}

export async function setPluginEnabled(id: string, enabled: boolean): Promise<void> {
  await operation('set_enabled', { id, enabled });
}

export async function installPluginFromFile(path: string): Promise<void> {
  await operation('install_file', { path });
}

export async function uninstallPlugin(id: string): Promise<void> {
  await operation('uninstall', { id });
}

export async function addStore(store: Store): Promise<void> {
  await operation('stores_add', { store });
}

export async function removeStore(id: string): Promise<void> {
  await operation('stores_remove', { id });
}

export async function resetPluginSource(): Promise<void> {
  await invokeCommand('plugin_source_clear', {});
}

export async function listStorePackages(
  id: string,
): Promise<{ supported: boolean; packages: StorePackage[] }> {
  const result = await operation<{ supported: boolean; packages?: StorePackage[] }>('available', {
    id,
  });
  return { supported: result.supported, packages: result.packages ?? [] };
}

export interface PluginUpdates {
  updates: PluginUpdate[];
  errors: string[];
}

export async function listPluginUpdates(): Promise<PluginUpdates> {
  const result = await operation<{ updates?: PluginUpdate[]; errors?: string[] }>('updates', {});
  return { updates: result.updates ?? [], errors: result.errors ?? [] };
}

export async function updatePluginFromStore(store: string, name: string): Promise<void> {
  await operation('install_from_store', { id: store, name });
}

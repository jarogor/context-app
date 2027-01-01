import { invokeCommand } from '../../shared/app-bridge';

export interface UpdateSource {
  kind: 'file' | 'network';
  location: string;
}

export interface UpdateConfig {
  source: UpdateSource | null;
  check_on_startup: boolean;
  skipped_version?: string | null;
}

export interface AvailableCore {
  current_version: string;
  version: string;
  notes: string;
  mode: string;
}

export interface UpdateCheck {
  source: UpdateSource | null;
  core: AvailableCore | null;
  checked_at_millis: number;
  errors: string[];
}

export interface UpdateStatus {
  current_version: string;
  config: UpdateConfig;
  last_check: UpdateCheck | null;
}

export interface ApplyOutcome {
  version: string;
  restart_required: boolean;
  log_path: string;
}

export interface UpdateBootstrap {
  status: UpdateStatus | null;
  error: string;
}

export async function loadUpdateStatus(): Promise<UpdateStatus> {
  return (await invokeCommand('update_status', {})) as UpdateStatus;
}

export async function saveUpdateSource(source: UpdateSource): Promise<UpdateConfig> {
  return (await invokeCommand('update_source_set', { source })) as UpdateConfig;
}

export async function clearUpdateSource(): Promise<UpdateConfig> {
  return (await invokeCommand('update_source_clear', {})) as UpdateConfig;
}

export async function saveCheckOnStartup(enabled: boolean): Promise<UpdateConfig> {
  return (await invokeCommand('update_check_on_startup_set', { enabled })) as UpdateConfig;
}

export async function checkCoreUpdate(): Promise<UpdateCheck> {
  return (await invokeCommand('update_check', {})) as UpdateCheck;
}

export async function applyCoreUpdate(): Promise<ApplyOutcome> {
  return (await invokeCommand('update_apply', {})) as ApplyOutcome;
}

export async function skipCoreUpdate(version: string): Promise<UpdateConfig> {
  return (await invokeCommand('update_skip', { version })) as UpdateConfig;
}

export async function restartApplication(): Promise<void> {
  await invokeCommand('update_restart', {});
}

export async function quitForCoreUpdate(): Promise<void> {
  await invokeCommand('update_quit', {});
}

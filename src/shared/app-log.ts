import { invokeCommand } from './app-bridge';

export type LogSeverity = 'error' | 'warn' | 'info' | 'debug' | 'trace';

export interface AppLogEntry {
  message: string;
  severity?: LogSeverity;
  source?: string;
  details?: Record<string, unknown>;
}

export async function logEvent(entry: AppLogEntry): Promise<void> {
  await invokeCommand('app_log', {
    severity: entry.severity ?? 'info',
    message: entry.message,
    source: entry.source ?? 'core',
    details: entry.details ?? {},
  });
}

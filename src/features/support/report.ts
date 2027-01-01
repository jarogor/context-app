import { invokeCommand } from '../../shared/app-bridge';

export interface SupportReport {
  file_name: string;
  content: string;
}

export async function buildSupportReport(): Promise<SupportReport> {
  return (await invokeCommand('support_report', {})) as SupportReport;
}

export async function saveSupportReport(report: SupportReport): Promise<string | null> {
  return (await invokeCommand('support_report_save', { report })) as string | null;
}

export async function exportSupportReport(): Promise<string | null> {
  const report = await buildSupportReport();
  return saveSupportReport(report);
}

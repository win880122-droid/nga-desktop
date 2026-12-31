import { NgaApiError } from '@shared/types';

export function parseIpcError(err: unknown): NgaApiError {
  const raw = err instanceof Error ? err.message : String(err);
  // Electron ipcRenderer prefixes error messages with "Error invoking remote method '...': Error: "
  const jsonStart = raw.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(raw.slice(jsonStart)) as Partial<NgaApiError>;
      if (parsed.code && parsed.message) {
        return { code: parsed.code, message: parsed.message };
      }
    } catch {
      // fall through
    }
  }
  return { code: 'API_ERROR', message: raw };
}

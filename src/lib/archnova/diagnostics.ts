export type DiagnosticLevel = "info" | "warn" | "error";

export interface DiagnosticEntry {
  id: string;
  timestamp: string;
  level: DiagnosticLevel;
  source: string;
  message: string;
}

export const DIAGNOSTICS_STORAGE_KEY = "archnova_diagnostics_v1";
export const MAX_DIAGNOSTIC_ENTRIES = 25;

export function sanitizeDiagnosticMessage(raw: string): string {
  const trimmed = (raw || "Unknown diagnostic event").trim();
  // Strip base64/data URLs so user floor plan images are never retained in diagnostic logs
  const scrubbed = trimmed.replace(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/g, "[REDACTED_IMAGE_DATA]");
  return scrubbed.length > 280 ? `${scrubbed.slice(0, 277)}...` : scrubbed;
}

function isDiagnosticsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_DIAGNOSTICS !== "false";
}

export function readDiagnostics(): DiagnosticEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(DIAGNOSTICS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiagnosticEntry[]) : [];
  } catch {
    return [];
  }
}

export function recordDiagnostic(
  level: DiagnosticLevel,
  source: string,
  rawMessage: string
): DiagnosticEntry | null {
  if (!isDiagnosticsEnabled()) return null;
  const entry: DiagnosticEntry = {
    id: `diag_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    level,
    source: sanitizeDiagnosticMessage(source).slice(0, 48),
    message: sanitizeDiagnosticMessage(rawMessage),
  };

  if (typeof window !== "undefined") {
    try {
      const existing = readDiagnostics();
      const next = [...existing, entry].slice(-MAX_DIAGNOSTIC_ENTRIES);
      window.sessionStorage.setItem(DIAGNOSTICS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota failures for non-critical diagnostics
    }
  }
  return entry;
}

export function clearDiagnostics(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(DIAGNOSTICS_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function formatDiagnosticsReport(entries: DiagnosticEntry[] = readDiagnostics()): string {
  const header = [
    `ArchNova Studio Diagnostics`,
    `Timestamp: ${new Date().toISOString()}`,
    `Environment: ${process.env.NEXT_PUBLIC_APP_ENV || "production"}`,
    `Entries: ${entries.length}`,
    "---",
  ].join("\n");

  if (entries.length === 0) {
    return `${header}\nNo warnings or errors recorded in this session.`;
  }

  const lines = entries.map(
    (e) => `[${e.timestamp}] [${e.level.toUpperCase()}] [${e.source}] ${e.message}`
  );
  return `${header}\n${lines.join("\n")}`;
}

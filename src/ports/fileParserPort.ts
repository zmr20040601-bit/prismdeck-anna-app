import type { CitationItem, ThemeConfig } from "../domain/schema/deck";

export interface ParseResult {
  fileName: string;
  format: string;
  citations: CitationItem[];
  extractedTheme?: ThemeConfig;
  warning?: string;
  truncated: boolean;
}

export interface UploadedFileLike {
  name: string;
  bytes: Uint8Array;
}

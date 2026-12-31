import { saveAndShare } from "./platform";

export type CsvCell = string | number | null | undefined;

function escape(cell: CsvCell, decimalComma: boolean): string {
  if (cell == null) return "";
  let s = typeof cell === "number" ? String(cell) : cell;
  if (typeof cell === "number" && decimalComma) s = s.replace(".", ",");
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC 4180 with `;` separator and UTF-8 BOM so Excel (FR/AR) opens it correctly. */
export function toCsv(headers: string[], rows: CsvCell[][], decimalComma: boolean): string {
  const lines = [headers, ...rows].map((r) => r.map((c) => escape(c, decimalComma)).join(";"));
  return `\uFEFF${lines.join("\r\n")}`;
}

export async function downloadCsv(fileName: string, headers: string[], rows: CsvCell[][], decimalComma: boolean): Promise<void> {
  await saveAndShare(fileName, new Blob([toCsv(headers, rows, decimalComma)], { type: "text/csv;charset=utf-8" }));
}

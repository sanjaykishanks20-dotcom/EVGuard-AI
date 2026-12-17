/** Strict local CSV parsing. No uploaded content is executed or persisted. */
export const MAX_CSV_BYTES = 1024 * 1024;
export type Observation = Record<string, number>;
export interface ContractCheck {
  rows: number; found: number; missing: string[]; unknown: string[]; errors: string[];
  observations: Observation[]; valid: boolean;
}

export function parseCsv(text: string): string[][] {
  if (new TextEncoder().encode(text).length > MAX_CSV_BYTES) throw new Error("CSV exceeds the 1 MiB limit.");
  text = text.replace(/^\uFEFF/, "");
  const rows: string[][] = []; let row: string[] = [], field = "", quoted = false, closed = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else { quoted = false; closed = true; } }
      else field += c;
    } else if (c === "," || c === "\n" || c === "\r") {
      row.push(field); field = ""; closed = false;
      if (c !== ",") { rows.push(row); row = []; if (c === "\r" && text[i + 1] === "\n") i++; }
    } else if (c === '"' && !field && !closed) quoted = true;
    else { if (closed || c === '"') throw new Error("Malformed CSV quoting."); field += c; }
  }
  if (quoted) throw new Error("Unclosed CSV quote.");
  if (field || row.length || closed) { row.push(field); rows.push(row); }
  return rows;
}

export function validateCsv(text: string, features: readonly string[]): ContractCheck {
  const result: ContractCheck = { rows: 0, found: 0, missing: [], unknown: [], errors: [], observations: [], valid: false };
  let table: string[][];
  try { table = parseCsv(text); } catch (error) { result.errors.push((error as Error).message); return result; }
  const header = table.shift() ?? [];
  result.rows = table.length;
  result.missing = features.filter(name => !header.includes(name));
  result.unknown = header.filter(name => !features.includes(name));
  result.found = features.length - result.missing.length;
  if (new Set(header).size !== header.length) result.errors.push("Duplicate column names are not allowed.");
  if (result.rows !== 10) result.errors.push(`Exactly 10 observations required; received ${result.rows}.`);
  if (result.missing.length) result.errors.push(`Missing required columns: ${result.missing.join(", ")}`);
  if (result.unknown.length) result.errors.push(`Unknown columns rejected: ${result.unknown.join(", ")}. Remove metadata explicitly.`);
  if (result.errors.length) return result;
  const numeric = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
  for (const [index, cells] of table.entries()) {
    if (cells.length !== header.length) { result.errors.push(`Observation ${index + 1}: expected ${header.length} cells, got ${cells.length}.`); continue; }
    const observation: Observation = {};
    for (const feature of features) {
      const value = cells[header.indexOf(feature)]?.trim() ?? "";
      const converted = Number(value);
      if (!numeric.test(value) || !Number.isFinite(converted) || !Number.isFinite(Math.fround(converted))) {
        if (result.errors.length < 30) result.errors.push(`Observation ${index + 1}, ${feature}: a finite decimal number is required.`);
      } else observation[feature] = converted;
    }
    result.observations.push(observation);
  }
  result.valid = result.errors.length === 0;
  return result;
}

export function inputTemplate(features: readonly string[]) {
  return features.join(",") + "\r\n" + Array.from({ length: 10 }, () => features.map(() => "").join(",")).join("\r\n") + "\r\n";
}

// Only observations can enter a request; optional reference labels stay in UI state.
export function predictionPayload(check: ContractCheck) {
  if (!check.valid) throw new Error("Input contract is invalid.");
  return { observations: check.observations };
}

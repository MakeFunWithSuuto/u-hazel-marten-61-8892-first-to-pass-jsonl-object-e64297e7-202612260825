import { mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BYTE_TAB = 0x09;
const BYTE_LF = 0x0a;
const BYTE_CR = 0x0d;
const BYTE_SPACE = 0x20;
const BYTE_LBRACE = 0x7b;
const BYTE_RBRACE = 0x7d;

function isJsonWhitespaceByte(byte: number): boolean {
  return byte === BYTE_SPACE || byte === BYTE_TAB || byte === BYTE_CR;
}

/**
 * Checks whether buf[start..end) (which never contains 0x0A LF) is a single
 * RFC 8259 JSON value whose top-level value is an object.
 */
export function isJsonObjectLine(buf: Buffer, start: number, end: number): boolean {
  let left = start;
  while (left < end && isJsonWhitespaceByte(buf[left])) {
    left += 1;
  }
  if (left >= end || buf[left] !== BYTE_LBRACE) {
    return false;
  }

  let right = end - 1;
  while (right > left && isJsonWhitespaceByte(buf[right])) {
    right -= 1;
  }
  if (right <= left || buf[right] !== BYTE_RBRACE) {
    return false;
  }

  // Exact empty object "{}" surrounded only by RFC 8259 whitespace.
  if (right === left + 1) {
    return true;
  }

  // Every byte outside [left, right] was strictly RFC 8259 whitespace (0x20/0x09/0x0D),
  // so parsing buf[left..right+1) is equivalent to parsing the full line.
  const text = buf.toString('utf8', left, right + 1);
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

/**
 * Filters a raw JSONL byte buffer, splitting strictly on LF (0x0A) and keeping
 * only lines that parse per RFC 8259 as a single top-level JSON object.
 * Each kept line is emitted byte-for-byte unchanged followed by a single LF (0x0A).
 */
export function filterJsonlObjects(input: Buffer): Buffer {
  if (input.length === 0) {
    return Buffer.alloc(0);
  }

  // Output is at most input.length + 1 (only when the last line has no trailing LF and passes).
  const out = Buffer.allocUnsafe(input.length + 1);
  let outPos = 0;
  let start = 0;

  while (start < input.length) {
    const nl = input.indexOf(BYTE_LF, start);
    const end = nl === -1 ? input.length : nl;

    if (isJsonObjectLine(input, start, end)) {
      if (end > start) {
        input.copy(out, outPos, start, end);
        outPos += end - start;
      }
      out[outPos] = BYTE_LF;
      outPos += 1;
    }

    start = nl === -1 ? input.length : nl + 1;
  }

  return out.subarray(0, outPos);
}

function findInputFile(inputDir: string): string {
  const candidates = readdirSync(inputDir)
    .filter((name) => name.endsWith('.in') && statSync(join(inputDir, name)).isFile())
    .sort();
  if (candidates.length === 0) {
    throw new Error(`No .in file found in ${inputDir}`);
  }
  return candidates[0];
}

export function run(inputDir: string, outputDir: string): void {
  const inputName = findInputFile(inputDir);
  const id = inputName.slice(0, -3);
  const inputPath = join(inputDir, inputName);
  const outputPath = join(outputDir, `${id}.out`);

  const raw = readFileSync(inputPath);
  const filtered = filterJsonlObjects(raw);

  mkdirSync(outputDir, { recursive: true });
  writeFileSync(outputPath, filtered);
}

function canonicalPath(p: string): string {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
}

function isDirectExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  return canonicalPath(entry) === canonicalPath(fileURLToPath(import.meta.url));
}

if (isDirectExecution()) {
  const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  run(inputDir, outputDir);
}

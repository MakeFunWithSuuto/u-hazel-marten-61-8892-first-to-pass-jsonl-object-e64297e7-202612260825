import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { filterJsonlObjects } from '../main.ts';

const MAIN_PATH = fileURLToPath(new URL('../main.ts', import.meta.url));

function runCli(caseId: string, content: Buffer): Buffer {
  const dir = mkdtempSync(join(tmpdir(), 'jsonl-filter-test-'));
  try {
    const inDir = join(dir, 'in');
    const outDir = join(dir, 'out');
    mkdirSync(inDir);
    mkdirSync(outDir);
    writeFileSync(join(inDir, `${caseId}.in`), content);
    execFileSync(process.execPath, [MAIN_PATH], {
      env: { ...process.env, MAKEFUN_INPUT_DIR: inDir, MAKEFUN_OUTPUT_DIR: outDir },
      stdio: 'pipe',
    });
    return readFileSync(join(outDir, `${caseId}.out`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('empty file (0 bytes) produces an existing 0-byte output file', () => {
  const out = runCli('empty', Buffer.alloc(0));
  assert.equal(out.length, 0);
});

test('file with no passing lines produces an existing 0-byte output file', () => {
  const input = Buffer.from('\n   \n\t\r\n[1,2]\nnull\ntrue\n"hello"\n42\nbad\n');
  const out = runCli('none-pass', input);
  assert.equal(out.length, 0);
});

test('line endings: LF-only splitting, CR preserved, lone CR inside object vs between objects, missing trailing LF', () => {
  const lines = [
    '{"crlf":1}\r',
    '{"cr_inside":\r1}',
    '{"two":1}\r{"objects":2}',
    '  \t{"padded":true}\t \r',
    '{"last_no_lf":1}',
  ];
  const raw = Buffer.from(lines.join('\n'), 'utf8');
  const actual = filterJsonlObjects(raw);
  const expected = Buffer.from(
    '{"crlf":1}\r\n' +
    '{"cr_inside":\r1}\n' +
    '  \t{"padded":true}\t \r\n' +
    '{"last_no_lf":1}\n',
    'utf8',
  );
  assert.deepEqual(actual, expected);
});

test('special keys: __proto__, constructor, length, toJSON, empty key, numeric keys, duplicates, empty object', () => {
  const kept = [
    '{}',
    '{"__proto__":null}',
    '{"__proto__":[]}',
    '{"__proto__":{"polluted":1}}',
    '{"constructor":123}',
    '{"length":5}',
    '{"toJSON":"not-a-fn"}',
    '{"":"empty-key"}',
    '{"10":"ten","2":"two"}',
    '{"dup":1,"dup":2,"dup":3}',
  ];
  const input = Buffer.from(kept.join('\n') + '\n', 'utf8');
  assert.deepEqual(filterJsonlObjects(input), input);
});

test('RFC 8259 numbers: valid forms kept unchanged, invalid forms dropped', () => {
  const valid = [
    '{"n":0}',
    '{"n":-0}',
    '{"n":1.0}',
    '{"n":1e0}',
    '{"n":1E+0}',
    '{"n":1e-0}',
    '{"n":9007199254740993}',
    '{"n":1e400}',
    '{"n":-1e400}',
    '{"n":0.0000000000000000000000001}',
  ];
  const invalid = [
    '{"n":01}',
    '{"n":-01}',
    '{"n":+1}',
    '{"n":1.}',
    '{"n":.5}',
    '{"n":0x1F}',
    '{"n":NaN}',
    '{"n":Infinity}',
    '{"n":-Infinity}',
    '{"n":1e}',
    '{"n":1e+}',
    '{"n":--1}',
  ];
  const input = Buffer.from([...valid, ...invalid].join('\n') + '\n', 'utf8');
  const expected = Buffer.from(valid.join('\n') + '\n', 'utf8');
  assert.deepEqual(filterJsonlObjects(input), expected);
});

test('strings, escapes, lone surrogates, raw control characters, and Unicode line/space lookalikes', () => {
  const valid = [
    '{"s":"\\u0041\\/\\b\\f\\n\\r\\t\\\\\\""}',
    '{"lone_high":"\\ud800"}',
    '{"lone_low":"\\udfff"}',
    '{"del":"\u007f"}',
    '{"ls_ps_nel":"a\u2028b\u2029c\u0085d"}',
    '{"utf8":"é 中 😀 𝄞"}',
    '{"braces":"}{][\\"{}"}',
  ];
  const invalid = [
    '{"raw_tab":"a\tb"}',
    '{"raw_cr":"a\rb"}',
    '{"raw_nul":"a\u0000b"}',
    '{"raw_us":"a\u001fb"}',
    '{"bad_esc":"\\x41"}',
    '{"bad_esc2":"\\\'"}',
    '{"bad_uni":"\\u123"}',
    '\u00a0{"nbsp_before":1}',
    '{"nbsp_inside":\u00a01}',
    '{"ff_after":1}\f',
    '{"vt_after":1}\v',
    '{"ls_after":1}\u2028',
    '{"ps_after":1}\u2029',
    '{"nul_after":1}\u0000',
  ];
  const input = Buffer.from([...valid, ...invalid].join('\n') + '\n', 'utf8');
  const expected = Buffer.from(valid.join('\n') + '\n', 'utf8');
  assert.deepEqual(filterJsonlObjects(input), expected);
});

test('top-level non-objects and malformed objects are dropped', () => {
  const dropped = [
    '[]',
    '[{"a":1}]',
    '"{\\"a\\":1}"',
    'true',
    'false',
    'null',
    '123',
    "{'a':1}",
    '{a:1}',
    '{"a":1,}',
    '{"a":[1,]}',
    '{"a":1',
    '{"a":1}}',
    '{"a":1}{"b":2}',
    '{"a":1} {"b":2}',
    '{"a":1},',
    '{"a":1} // note',
    '/* comment */{"a":1}',
    '{"a"}',
    '{:1}',
  ];
  const input = Buffer.from(dropped.join('\n') + '\n', 'utf8');
  assert.equal(filterJsonlObjects(input).length, 0);
});

test('deep nesting up to 1,000 open objects/arrays passes and mismatched closing fails', () => {
  const depthObj = '{"a":'.repeat(1000) + '1' + '}'.repeat(1000);
  const depthArr = '{"a":' + '['.repeat(999) + '1' + ']'.repeat(999) + '}';
  const missingClose = '{"a":'.repeat(1000) + '1' + '}'.repeat(999);
  const extraClose = '{"a":'.repeat(1000) + '1' + '}'.repeat(1001);
  const wrongClose = '{"a":' + '['.repeat(999) + '1' + ']'.repeat(998) + '}}';

  const input = Buffer.from([depthObj, depthArr, missingClose, extraClose, wrongClose].join('\n') + '\n', 'utf8');
  const expected = Buffer.from([depthObj, depthArr].join('\n') + '\n', 'utf8');
  assert.deepEqual(filterJsonlObjects(input), expected);
});

test('long lines (1,000,000 bytes) and determinism across two CLI runs', () => {
  const longStrPayload = 'x'.repeat(1_000_000 - '{"s":""}'.length);
  const longObj = `{"s":"${longStrPayload}"}`;
  assert.equal(Buffer.byteLength(longObj, 'utf8'), 1_000_000);

  const paddedObj = '{"k":1}' + ' '.repeat(1_000_000 - 7);
  const spacesOnly = ' '.repeat(1_000_000);
  const brokenAtEnd = `{"s":"${'a'.repeat(1_000_000 - 8)}"`;

  const input = Buffer.from([longObj, paddedObj, spacesOnly, brokenAtEnd].join('\n') + '\n', 'utf8');
  const expected = Buffer.from([longObj, paddedObj].join('\n') + '\n', 'utf8');

  const run1 = runCli('long', input);
  const run2 = runCli('long', input);
  assert.deepEqual(run1, expected);
  assert.deepEqual(run2, expected);
});

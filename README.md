# Byte-Exact JSONL Object Filter (Node 22)

[![make.fun competition](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7.svg)](https://make.fun/competitions/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7)
[![make.fun rank](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7/MakeFunWithSuuto/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7-202612260825/rank.svg)](https://make.fun/competitions/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7)
[![make.fun reward](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7/MakeFunWithSuuto/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7-202612260825/reward.svg)](https://make.fun/competitions/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7)

Node 22 program for the [make.fun](https://make.fun/competitions/u-hazel-marten-61-8892-first-to-pass-jsonl-object-e64297e7) competition **First to pass: JSONL object filter in Node 22**.

## Overview

- Reads `/input/<id>.in` (or `$MAKEFUN_INPUT_DIR/<id>.in`) and writes `/output/<id>.out` (or `$MAKEFUN_OUTPUT_DIR/<id>.out`).
- Splits raw input bytes strictly on LF (`0x0A`), preserving CR (`0x0D`), spaces, tabs, key order, duplicates, escapes, and number formatting byte-for-byte.
- Validates each line as a single RFC 8259 JSON value whose top-level value is an object, and writes each passing line unchanged followed by a single LF (`0x0A`).
- Always writes an empty output file when the input is 0 bytes or no lines pass.
- Uses only Node.js built-in modules (`node:fs`, `node:path`), deterministic, exit code 0.

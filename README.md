# Fastest Nested JSON Flattener to Dotted CSV

[![make.fun · u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/bbulls013/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/bbulls013/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Entry for the make.fun bounty "Fastest Nested JSON Flattener to Dotted
CSV" (least CPU time wins). `main.ts` is a one-line shim into
`main.mjs`, which holds the whole program.

## What it does

Reads the single `/input/<id>.in` file: a JSON array of objects.
Nested plain objects are flattened into dotted column names
(`user.address.city`), arrays stay as compact JSON text, and
null/missing fields become empty cells. The header is every column
name any row has, sorted in JavaScript's default UTF-16 string order;
rows follow in input order. A field is quoted only when it contains a
comma, a double quote, LF, or CR (quotes doubled inside), every line
ends with LF, and the result is written to `/output/<id>.out`.

## Why it is fast

- `JSON.parse` decodes in native code; the raw text is never
  re-scanned in JavaScript.
- Rows are stored as flat `[columnId, cell, ...]` lists, so sparse
  rows never allocate a dense row while walking.
- Column names map to integer ids through a null-prototype object
  (so `__proto__` and `constructor` are ordinary columns), then ids
  are remapped once into sorted order.
- Sparse rows emit by sorting their few cells and filling gaps with
  prebuilt comma strings; dense rows use an array join.
- Cells are quoted only while emitting, and the output is built as
  one string rope written in a single call.

Verified byte-for-byte against all five kit examples (including the
0.8 MB practice case), deterministic across repeated runs, and
checked on edge cases: `__proto__`/`constructor` keys, dotted-key
collisions, empty input, no-column rows, UTF-16 sort with emoji and
U+E000, JSON escapes, exponent numbers, nested arrays, quoted
headers, and 32-level nesting.

## Run

```sh
node main.ts            # reads /input/<id>.in, writes /output/<id>.out
node main.ts in.json out.csv   # explicit paths, for local testing
```

Node.js 22+, standard library only, no dependencies.

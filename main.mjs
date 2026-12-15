// Fastest Nested JSON Flattener to Dotted CSV
//
// Reads a JSON array of objects, flattens nested plain objects into
// dotted column names, and writes a CSV table whose columns are the
// sorted union of every flattened name. Arrays stay as compact JSON
// text, null and missing fields are empty cells, and a field is quoted
// only when it holds a comma, a double quote, LF, or CR.
//
// Speed notes (least CPU wins):
// - JSON.parse does the decoding in native code; we never re-scan the
//   raw text in JavaScript.
// - Each row is kept as a flat [columnId, cell, columnId, cell, ...]
//   list, so sparse rows never allocate a dense row while walking.
// - Column names map to small integer ids through a null-prototype
//   object, which also keeps "__proto__" and "constructor" as ordinary
//   column names. After the walk, ids are remapped once into sorted
//   column order instead of hashing names again per cell.
// - Sparse rows are emitted by sorting their few cells and filling the
//   gaps with prebuilt comma strings; dense rows use an array join.
// - Cells are stored unquoted and quoted only while emitting, which
//   benchmarked faster than quoting during the walk (the quoted copy
//   then lives only in the output rope, not in every row list).
// - Output is built as one string rope and written in a single call.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

// The grader puts exactly one <id>.in file in /input and expects
// /output/<id>.out. Explicit paths are accepted for local testing.
let inputPath = process.argv[2];
let outputPath = process.argv[3];
if (!inputPath) {
  const name = readdirSync('/input')[0];
  inputPath = '/input/' + name;
  outputPath = '/output/' + name.slice(0, -3) + '.out';
}

const rowsIn = JSON.parse(readFileSync(inputPath, 'utf8'));

// Column registry: name -> provisional id, plus id -> name.
const columnId = Object.create(null);
const columnNames = [];
const rows = [];

const NEEDS_QUOTES = /[",\n\r]/;

function quoteField(text) {
  const hit = NEEDS_QUOTES.exec(text);
  if (hit === null) return text;
  // Only pay for the quote-doubling pass when a quote is really there.
  if (hit[0] === '"' || text.indexOf('"', hit.index + 1) !== -1) {
    return '"' + text.replaceAll('"', '""') + '"';
  }
  return '"' + text + '"';
}

function registerColumn(name) {
  let id = columnId[name];
  if (id === undefined) {
    id = columnNames.length;
    columnId[name] = id;
    columnNames.push(name);
  }
  return id;
}

// Walk one object, appending [columnId, finishedCell] pairs.
// `prefix` already ends with '.' for nested objects (or is empty at
// the top), so a column name is a single concatenation.
function walk(obj, prefix, pairs) {
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const value = obj[key];
    const name = prefix + key;
    if (typeof value === 'object' && value !== null) {
      if (Array.isArray(value)) {
        pairs.push(registerColumn(name), JSON.stringify(value));
      } else {
        walk(value, name + '.', pairs);
      }
    } else if (value === null) {
      pairs.push(registerColumn(name), '');
    } else if (typeof value === 'string') {
      pairs.push(registerColumn(name), value);
    } else {
      // Numbers and booleans: String form matches JSON.stringify here.
      pairs.push(registerColumn(name), '' + value);
    }
  }
}

for (let r = 0; r < rowsIn.length; r++) {
  const pairs = [];
  walk(rowsIn[r], '', pairs);
  rows.push(pairs);
}

// Default sort is UTF-16 code-unit order, exactly as required.
const sortedNames = columnNames.slice().sort();
const columnCount = sortedNames.length;
// Provisional id -> final column index.
const remap = new Int32Array(columnCount);
for (let i = 0; i < columnCount; i++) {
  remap[columnId[sortedNames[i]]] = i;
}

let out = sortedNames.map(quoteField).join(',') + '\n';

// Prebuilt comma runs for filling sparse gaps: commas[k] is k commas.
const commas = [''];
for (let i = 1; i <= columnCount; i++) commas.push(commas[i - 1] + ',');

for (let r = 0; r < rows.length; r++) {
  const pairs = rows[r];
  if (pairs.length * 2 < columnCount) {
    // Sparse row: insertion-sort the few pairs by final column index,
    // then emit cells with comma-run gaps between them.
    for (let i = 2; i < pairs.length; i += 2) {
      const id = pairs[i];
      const cell = pairs[i + 1];
      const at = remap[id];
      let j = i - 2;
      while (j >= 0 && remap[pairs[j]] > at) {
        pairs[j + 2] = pairs[j];
        pairs[j + 3] = pairs[j + 1];
        j -= 2;
      }
      pairs[j + 2] = id;
      pairs[j + 3] = cell;
    }
    let prev = -1;
    for (let i = 0; i < pairs.length; i += 2) {
      const at = remap[pairs[i]];
      out += commas[prev === -1 ? at : at - prev] + quoteField(pairs[i + 1]);
      prev = at;
    }
    if (columnCount > 0) {
      out += commas[prev === -1 ? columnCount - 1 : columnCount - 1 - prev];
    }
    out += '\n';
  } else {
    // Dense row: holes in the array map/join as empty cells.
    const cells = new Array(columnCount);
    for (let i = 0; i < pairs.length; i += 2) {
      cells[remap[pairs[i]]] = pairs[i + 1];
    }
    out += cells.map(quoteField).join(',') + '\n';
  }
}

writeFileSync(outputPath, out);

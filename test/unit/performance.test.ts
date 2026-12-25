import fs from 'node:fs';
import path from 'node:path';

import { Language, Parser } from '@willbooster/web-tree-sitter';
import { expect, test } from 'vitest';

import treeSitterJson from '../../tree-sitter.json';
const Root = path.join(import.meta.dirname, '../..');
// The Wasm build is the one the package ships.
const WasmPath = path.join(Root, 'tree-sitter-javascript.wasm');
await Parser.init();
const parser = new Parser();
parser.setLanguage(await Language.load(WasmPath));

function mtime(file: string): number {
  return fs.statSync(path.resolve(Root, file)).mtimeMs;
}

// The tests load the Wasm build as it is, so a check against a stale one would pass after a source edit that
// brings the slowdown back.
for (const grammar of treeSitterJson.grammars) {
  test(`uses a current ${grammar.name} Wasm build`, () => {
    const parserPath = path.join(grammar.path, 'src/parser.c');
    const sources = [
      parserPath,
      path.join(grammar.path, 'src/scanner.c'),
      path.join(grammar.path, 'src/tree_sitter/parser.h'),
      ...(grammar['external-files'] ?? []),
    ];
    expect(
      Math.max(mtime('tree-sitter.json'), mtime('grammar.js'), mtime(path.join(grammar.path, 'grammar.js'))) >
        mtime(parserPath),
      'generation inputs changed after parser generation; run `bun run build/ci`'
    ).toBe(false);
    expect(
      Math.max(...sources.map(mtime)) > mtime(`tree-sitter-${grammar.name}.wasm`),
      'parser sources changed after the Wasm build; run `bun run build/ci`'
    ).toBe(false);
  });
}

// Recovering from many errors and parsing deep nesting must stay linear: ten times the input takes about ten times as
// long, against a hundred times for quadratic growth. The check compares the two sizes instead of using
// a fixed limit, since CI runners differ several-fold in speed. The parses are timed in the CPU time of the thread that
// runs them: wall-clock time is inflated unevenly by the test files running alongside, and the process's CPU time also
// counts the engine's background threads, which compile the Wasm build and collect garbage during the parses. Warm-up
// parses, alternating the sizes, and keeping the fastest of five runs each filter out the remaining noise; 18 leaves a
// margin over the ratios of 10.0 to 10.9 measured locally and fails for growth faster than about n^1.25.
test.each([
  { name: 'recovers from an error on each line', unit: '$ a\n', end: '', hasError: true },
  { name: 'parses nested arrow functions', unit: '(a) => ', end: 'a', hasError: false },
])('$name in linear time', { timeout: 60_000 }, ({ end, hasError, unit }) => {
  const small = unit.repeat(2000) + end;
  const large = unit.repeat(20_000) + end;
  parseCpuTime(large, hasError);
  parseCpuTime(large, hasError);
  let smallFastest = Infinity;
  let largeFastest = Infinity;
  for (let run = 0; run < 5; run++) {
    smallFastest = Math.min(smallFastest, parseCpuTime(small, hasError));
    largeFastest = Math.min(largeFastest, parseCpuTime(large, hasError));
  }
  expect(
    largeFastest / smallFastest,
    `2,000 repetitions took ${smallFastest} µs and 20,000 repetitions ${largeFastest} µs`
  ).toBeLessThan(18);
});

function parseCpuTime(source: string, hasError: boolean): number {
  const start = process.threadCpuUsage();
  const tree = parser.parse(source);
  const { system, user } = process.threadCpuUsage(start);
  if (!tree) throw new Error('The parser returned no tree');
  const actual = tree.rootNode.hasError;
  tree.delete();
  expect(actual).toBe(hasError);
  return system + user;
}

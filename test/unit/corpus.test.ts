import { describe, expect } from 'vitest';

import { testCommand } from './run.js';

describe.concurrent('Module and Script corpus', () => {
  for (const wasm of [false, true]) {
    testCommand(
      `parses with the ${wasm ? 'Wasm' : 'native'} build`,
      ['script/tree-sitter', 'test', wasm ? '--wasm' : '--debug-build'],
      wasm ? 900_000 : 300_000,
      {
        check: (output) => {
          expect(output).toContain('Script await identifiers and nested async functions');
          expect(output).toMatch(/Total parses: [1-9]\d*;/);
          expect(output).toContain('failed parses: 0;');
        },
      }
    );
  }
});

testCommand(
  'compiles both scanners as C11',
  [
    'cc',
    '-std=c11',
    '-pedantic-errors',
    '-Wno-strict-prototypes',
    '-Isrc',
    '-fsyntax-only',
    'src/scanner.c',
    'grammars/script/src/scanner.c',
  ],
  60_000
);

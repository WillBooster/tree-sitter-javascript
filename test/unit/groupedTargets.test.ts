import { Language, Parser } from '@willbooster/web-tree-sitter';
import { expect, test } from 'vitest';

const Following = 'const sentinel = 1;';

for (const goal of ['javascript', 'javascript_script']) {
  test(`preserves simple grouped targets across assignment consumers in ${goal}`, async () => {
    await Parser.init();
    const language = await Language.load(`tree-sitter-${goal}.wasm`);
    const parser = new Parser().setLanguage(language);
    try {
      for (const statement of [
        ...['=', '+=', '&&=', '||=', '??='].flatMap((operator) => [
          `((a)) ${operator} value;`,
          `((foo?.()).x) ${operator} value;`,
          `((a,b).x) ${operator} value;`,
        ]),
        '[(a)] = value;',
        '[(a) = 1] = value;',
        '[...(a)] = value;',
        '({ a: ((b)) = 1 } = value);',
        'for (((a)) in value) {}',
        'for (((foo())) of value) {}',
        '((a))++;',
        '++((foo()));',
      ]) {
        const source = `${statement} ${Following}`;
        const tree = parser.parse(source)!;
        try {
          expect(tree.rootNode.hasError, source).toBe(false);
          expect(tree.rootNode.lastNamedChild!.text, source).toBe(Following);
        } finally {
          tree.delete();
        }
      }
      for (const [source, expected] of [
        [
          '((a)) = value;',
          [
            [0, 5],
            [1, 4],
          ],
        ],
        [
          '++((foo()));',
          [
            [2, 11],
            [3, 10],
          ],
        ],
        [
          '((foo?.()).x) += value;',
          [
            [0, 13],
            [1, 10],
          ],
        ],
        [
          '[(a), ...((b))] = value;',
          [
            [1, 4],
            [9, 14],
            [10, 13],
          ],
        ],
        [
          'for (((a)) of value) {}',
          [
            [5, 10],
            [6, 9],
          ],
        ],
        [
          '\n  ((a)) = value;',
          [
            [3, 8],
            [4, 7],
          ],
        ],
      ] as const) {
        const tree = parser.parse(source)!;
        try {
          expect(tree.rootNode.hasError, source).toBe(false);
          expect(
            tree.rootNode.descendantsOfType('parenthesized_expression').map((node) => [node.startIndex, node.endIndex]),
            source
          ).toEqual(expected);
        } finally {
          tree.delete();
        }
      }
    } finally {
      parser.delete();
    }
  });

  test(`keeps update expressions apart from the following statement in ${goal}`, async () => {
    await Parser.init();
    const language = await Language.load(`tree-sitter-${goal}.wasm`);
    const parser = new Parser().setLanguage(language);
    try {
      for (const [source, statements] of [
        ['a !== (get)++\n\nx=>1;', ['a !== (get)++', 'x=>1;']],
        ['(a)\n++b;', ['(a)', '++b;']],
        ['(a)+ +b;', ['(a)+ +b;']],
      ] as const) {
        const tree = parser.parse(source)!;
        try {
          expect(tree.rootNode.hasError, source).toBe(false);
          expect(
            tree.rootNode.namedChildren.map((node) => node.text),
            source
          ).toEqual(statements);
        } finally {
          tree.delete();
        }
      }
    } finally {
      parser.delete();
    }
  });
}

import path from 'node:path';

import { Language, Parser } from '@willbooster/web-tree-sitter';
import { expect, test } from 'vitest';

await Parser.init();
const language = await Language.load(path.join(import.meta.dirname, '../../tree-sitter-javascript.wasm'));

test('restores the surrounding async context after a field initializer', () => {
  const source =
    'async function outer(){ class C { [await key] = async () => await\nvalue; next = 1\nlast; } await outside; }';
  const parser = new Parser().setLanguage(language);
  const tree = parser.parse(source)!;
  try {
    expect(tree.rootNode.hasError).toBe(false);
    expect(tree.rootNode.descendantsOfType('await_expression').map(({ text }) => text)).toEqual([
      'await key',
      'await\nvalue',
      'await outside',
    ]);
    const fields = tree.rootNode.descendantsOfType('class_body')[0]!.namedChildren;
    expect(fields).toHaveLength(3);
    expect(fields[0]!.childForFieldName('value')?.type).toBe('arrow_function');
    expect(fields[2]!.childForFieldName('name')?.text).toBe('last');
  } finally {
    tree.delete();
    parser.delete();
  }
});

test('restores the outer context after an initializer at the serialized context capacity', { timeout: 30_000 }, () => {
  const parser = new Parser().setLanguage(language);
  const nested = '(function(){'.repeat(8159) + 'await\nvalue;' + '})'.repeat(8159);
  const tree = parser.parse(`class C { field = ${nested}; } const after = await outside;`)!;
  try {
    expect(tree.rootNode.hasError).toBe(false);
    expect(tree.rootNode.descendantsOfType('function_expression')).toHaveLength(8159);
    expect(tree.rootNode.descendantsOfType('field_definition')).toHaveLength(1);
    expect(tree.rootNode.namedChildren.at(-1)!.type).toBe('lexical_declaration');
    expect(tree.rootNode.descendantsOfType('await_expression').map(({ text }) => text)).toEqual(['await outside']);
  } finally {
    tree.delete();
    parser.delete();
  }
});

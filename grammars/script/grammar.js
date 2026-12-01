// @ts-check

const { choice, grammar, optional, repeat, seq, sym } =
  /** @type {typeof globalThis & import('@willbooster/web-tree-sitter/dsl').DSL} */ (globalThis);

// oxlint-disable-next-line unicorn/prefer-module -- The CLI loads grammar extensions as CommonJS.
module.exports = grammar(require('../../grammar.js'), {
  name: 'javascript_script',
  rules: {
    program: () => seq(optional(sym('hash_bang_line')), repeat(sym('_statement'))),
    _lexical_pattern_contextual: (_, original) => {
      if (!original) throw new Error('Expected the base grammar lexical pattern rule');
      return choice(original, sym('_await_identifier'), sym('_yield_identifier'));
    },
  },
});

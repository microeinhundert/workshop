import { assert, describe, it } from '@effect/vitest';

import { strayCommentLines } from '#src/features/workspace/lib/stylesheet-comments.ts';

describe('stylesheet comments', () => {
  it('accepts a doc comment of one line and of several, at the top level and indented inside a block', () => {
    assert.deepStrictEqual(strayCommentLines('/**\n * Colors.\n */\n.tokens {\n  /**\n   * The canvas, behind every image.\n   *\n   * A second paragraph.\n   */\n  --color-canvas: #09080a;\n}\n'), []);
  });

  it('accepts a stylesheet without comments, and a comment opener inside a string', () => {
    assert.deepStrictEqual(strayCommentLines('.a {\n  color: red;\n}\n'), []);
    assert.deepStrictEqual(strayCommentLines(".a::before {\n  content: '/* not a comment */';\n}\n"), []);
    assert.deepStrictEqual(strayCommentLines('.a::before {\n  content: "/* \\" */";\n}\n'), []);
  });

  it('reports a comment on one line, with or without the second star', () => {
    assert.deepStrictEqual(strayCommentLines('/* Colors. */\n.a {\n}\n'), [1]);
    assert.deepStrictEqual(strayCommentLines('.a {\n}\n\n/** Colors. */\n.b {\n}\n'), [4]);
  });

  it('reports a comment that opens with a single star or with text after the opener', () => {
    assert.deepStrictEqual(strayCommentLines('/*\n * Colors.\n */\n'), [1]);
    assert.deepStrictEqual(strayCommentLines('/** Colors,\n * and more.\n */\n'), [1]);
  });

  it('reports a comment after a declaration on its line', () => {
    assert.deepStrictEqual(strayCommentLines('.a {\n  color: red; /**\n   * Red.\n   */\n}\n'), [2]);
  });

  it('reports a text line without its star, and a star out of line with the opener', () => {
    assert.deepStrictEqual(strayCommentLines('/**\n Colors.\n */\n'), [1]);
    assert.deepStrictEqual(strayCommentLines('/**\n *Colors.\n */\n'), [1]);
    assert.deepStrictEqual(strayCommentLines('  /**\n * Colors.\n   */\n'), [1]);
  });

  it('reports a closer with text before or after it, or out of line with the opener', () => {
    assert.deepStrictEqual(strayCommentLines('/**\n * Colors. */\n'), [1]);
    assert.deepStrictEqual(strayCommentLines('/**\n * Colors.\n */ .a {\n}\n'), [1]);
    assert.deepStrictEqual(strayCommentLines('/**\n * Colors.\n*/\n'), [1]);
  });

  it('reports a comment that holds no text', () => {
    assert.deepStrictEqual(strayCommentLines('/**\n */\n'), [1]);
  });

  it('reports each stray comment by the line it opens on', () => {
    assert.deepStrictEqual(strayCommentLines('/* One. */\n/**\n * Two.\n */\n.a {\n  /* Three. */\n}\n'), [1, 6]);
  });
});

import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, pipe, Predicate, Schema, String, Struct } from 'effect';

import { parse } from '#src/features/parser/model/parse.ts';
import { type AnyRedirection, type Command, type Pipeline, type Script, SimpleCommand, type Word } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The pipelines of a script's statements, flattened.
 */
const pipelinesOf = (script: Script): readonly Pipeline[] => {
  return Array.flatMap(script.statements, ({ body }) => {
    return body.pipelines;
  });
};

/**
 * The commands of a script's pipelines, flattened.
 */
const commandsOf = (script: Script): readonly Command[] => {
  return Array.flatMap(pipelinesOf(script), ({ commands }) => {
    return commands;
  });
};

/**
 * The first command of a parsed text, which the test expects to be simple.
 */
const firstSimple = (source: string): SimpleCommand => {
  return Option.getOrThrow(Array.findFirst(commandsOf(parse(source).script), Schema.is(SimpleCommand)));
};

/**
 * The texts of some words.
 */
const textsOf = (words: readonly Word[]) => {
  return Array.map(words, wordText);
};

/**
 * A redirection as it was written, or the name of its kind for a heredoc and a here-string.
 */
const redirectionText = (redirection: AnyRedirection) => {
  if (!Predicate.isTagged(redirection, 'Redirection')) {
    return redirection._tag;
  }

  return pipe(Option.getOrElse(redirection.descriptor, Function.constant('')), globalThis.String, String.concat(redirection.operator), String.concat(wordText(redirection.target)));
};

describe('parse', () => {
  it('reads statements separated by ;, & and newlines, background marked', () => {
    const { script } = parse('a; b & c\nd');

    assert.deepStrictEqual(
      Array.map(script.statements, ({ background }) => {
        return background;
      }),
      [false, true, false, false],
    );
  });

  it('joins pipelines with && and || and commands with | and |&', () => {
    const { script } = parse('a | b |& c && ! d || e');
    const lists = Array.map(script.statements, Struct.get('body'));

    assert.deepStrictEqual(Array.map(lists, Struct.get('operators')), [['&&', '||']]);
    assert.deepStrictEqual(
      Array.flatMap(lists, ({ pipelines }) => {
        return Array.map(pipelines, ({ negated, pipes }) => {
          return [negated, pipes];
        });
      }),
      [
        [false, ['|', '|&']],
        [true, []],
        [false, []],
      ],
    );
  });

  it('reads subshells, groups, if, while, until, for, case, functions and [[ ]]', () => {
    const source = '(a); { b; }; if c; then d; elif e; then f; else g; fi; while h; do i; done; until j; do k; done; for x in 1 2; do l; done; case $y in m|n) o;; *) p;; esac; q() { r; }; function s { t; }; [[ -f u && v ]]';

    assert.deepStrictEqual(
      Array.map(commandsOf(parse(source).script), ({ _tag }) => {
        return _tag;
      }),
      ['Subshell', 'Group', 'If', 'Loop', 'Loop', 'For', 'Case', 'FunctionDefinition', 'FunctionDefinition', 'SimpleCommand'],
    );
    assert.strictEqual(parse(source)._tag, 'Parsed');
  });

  it('reads assignments before the first word, and words after it', () => {
    const command = firstSimple('A=1 B+=x c d=2');

    assert.deepStrictEqual(
      Array.map(command.assignments, ({ append, name, value }) => {
        return [name, append, wordText(value)];
      }),
      [
        ['A', false, '1'],
        ['B', true, 'x'],
      ],
    );
    assert.deepStrictEqual(textsOf(command.words), ['c', 'd=2']);
  });

  it('reads redirections with their file descriptors, heredocs and here-strings', () => {
    const command = firstSimple('cmd <in >out 2>&1 &>>log 3<>rw <<<word <<-EOF\n\tbody\n\tEOF');

    assert.deepStrictEqual(Array.map(command.redirections, redirectionText), ['<in', '>out', '2>&1', '&>>log', '3<>rw', 'HereString', 'Heredoc']);
  });

  it("decodes $'…' quoting and joins quoted parts into one word", () => {
    assert.deepStrictEqual(textsOf(firstSimple(globalThis.String.raw`echo $'a\tb\u0041\101é\cA\q' "x"'y'z\ `).words), ['echo', 'a\tbAAé\u0001\\q', 'xyz ']);
  });

  it('keeps expansions and substitutions with their source text and nested scripts', () => {
    const command = firstSimple(`echo $HOME \${X:-y} $((1 + (2))) "$(git push)" \`ls\` <(cat a) >(tee b) $1 $? $ $'\\x42'`);

    assert.deepStrictEqual(textsOf(command.words), ['echo', '$HOME', `\${X:-y}`, '$((1 + (2)))', '$(git push)', '`ls`', '<(cat a)', '>(tee b)', '$1', '$?', '$', 'B']);
    assert.deepStrictEqual(
      Array.flatMap(command.words, ({ parts }) => {
        return Array.map(parts, ({ _tag }) => {
          return _tag;
        });
      }),
      ['Literal', 'Parameter', 'Parameter', 'Arithmetic', 'DoubleQuoted', 'CommandSubstitution', 'ProcessSubstitution', 'ProcessSubstitution', 'Parameter', 'Parameter', 'Literal', 'AnsiCQuoted'],
    );
  });

  it('gives each node the span of its text', () => {
    const source = 'echo  "a b" c';
    const command = firstSimple(source);

    assert.deepStrictEqual(
      Array.map(command.words, ({ span }) => {
        return pipe(source, String.slice(span.start, span.end));
      }),
      ['echo', '"a b"', 'c'],
    );
    assert.deepStrictEqual([command.span.start, command.span.end], [0, source.length]);
  });

  it('skips comments and joins lines a backslash continues', () => {
    assert.deepStrictEqual(textsOf(firstSimple('# note\ngit \\\npush # trailing').words), ['git', 'push']);
  });

  it('reads reserved words as plain words outside the command position and when quoted', () => {
    assert.deepStrictEqual(textsOf(firstSimple("echo if then fi; 'if' x").words), ['echo', 'if', 'then', 'fi']);
    assert.strictEqual(parse("'if' x")._tag, 'Parsed');
  });
});

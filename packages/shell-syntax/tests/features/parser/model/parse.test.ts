import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, pipe, Predicate, Result, Schema, String, Struct } from 'effect';

import { parse } from '#src/features/parser/model/parse.ts';
import type { Span } from '#src/features/syntax/model/span.ts';
import { type AnyRedirection, Arithmetic, ArithmeticCommand, ArithmeticFor, type Command, CommandSubstitution, Heredoc, type Pipeline, type Script, SimpleCommand, type Word } from '#src/features/syntax/model/syntax-tree.ts';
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
 * The words of each of a script's simple commands.
 */
const simpleCommandWords = (script: Script) => {
  return Array.filterMap(commandsOf(script), (command) => {
    if (Schema.is(SimpleCommand)(command)) {
      return Result.succeed(command.words);
    }

    return Result.failVoid;
  });
};

/**
 * The words of each of a script's simple commands, as text.
 */
const simpleCommandTexts = (script: Script) => {
  return Array.map(simpleCommandWords(script), textsOf);
};

/**
 * The words of a script's simple commands, flattened.
 */
const simpleWords = (script: Script) => {
  return Array.flatten(simpleCommandWords(script));
};

/**
 * The first command substitution among some words.
 */
const firstSubstitution = (words: readonly Word[]) => {
  return pipe(words, Array.flatMap(Struct.get('parts')), Array.findFirst(Schema.is(CommandSubstitution)), Option.getOrThrow);
};

/**
 * A node of the tree, which has a span.
 */
interface Spanned {
  readonly span: Span;
}

/**
 * The source text each node's span covers.
 */
const textsAt = (source: string, nodes: readonly Spanned[]) => {
  return Array.map(nodes, ({ span }) => {
    return pipe(source, String.slice(span.start, span.end));
  });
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

  it('reads an arithmetic command, ((…)), as one command with its text', () => {
    const result = parse('(( i += 2 )) >/dev/null && echo "$i"');
    const commands = commandsOf(result.script);

    assert.strictEqual(result._tag, 'Parsed');
    assert.deepStrictEqual(Array.map(commands, Struct.get('_tag')), ['ArithmeticCommand', 'SimpleCommand']);
    const arithmetic = Option.getOrThrow(Array.findFirst(commands, Schema.is(ArithmeticCommand)));

    assert.deepStrictEqual([wordText(arithmetic.expression), Array.map(arithmetic.redirections, redirectionText)], ['(( i += 2 ))', ['>/dev/null']]);
  });

  it('reads a C-style for loop, for ((…)), with its header and body', () => {
    const result = parse('for ((i = 0; i < (3); i++)); do git push; done\nfor ((;;)) do :; done');
    const loops = Array.filter(commandsOf(result.script), Schema.is(ArithmeticFor));

    assert.strictEqual(result._tag, 'Parsed');
    assert.deepStrictEqual(
      Array.map(loops, ({ header }) => {
        return wordText(header);
      }),
      ['((i = 0; i < (3); i++))', '((;;))'],
    );
    assert.deepStrictEqual(
      Array.flatMap(loops, ({ body }) => {
        return simpleCommandTexts(body);
      }),
      [['git', 'push'], [':']],
    );
  });

  it('reads the substitutions and expansions inside arithmetic as parts, a nested $((…)) by its own parts', () => {
    const command = firstSimple('echo $(( $(cat x) + `date` * $((y + $n)) ))');
    const arithmetic = pipe(command.words, Array.flatMap(Struct.get('parts')), Array.findFirst(Schema.is(Arithmetic)), Option.getOrThrow);

    assert.deepStrictEqual(Array.map(arithmetic.parts, Struct.get('_tag')), ['Literal', 'CommandSubstitution', 'Literal', 'CommandSubstitution', 'Literal', 'Literal', 'Parameter', 'Literal']);
  });

  it('reads (( as nested subshells when its parentheses do not close as a pair', () => {
    const result = parse('((cd a && ls) | cat)');

    assert.strictEqual(result._tag, 'Parsed');
    assert.deepStrictEqual(Array.map(commandsOf(result.script), Struct.get('_tag')), ['Subshell']);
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

  it('starts a heredoc body after the newline that ends its line, past a newline quoted on the line', () => {
    const source = 'cat <<EOF; echo "x\ny"\nbody\nEOF\necho after';
    const result = parse(source);
    const heredoc = Option.getOrThrow(Array.findFirst(firstSimple(source).redirections, Schema.is(Heredoc)));

    assert.strictEqual(result._tag, 'Parsed');
    assert.deepStrictEqual(heredoc.body, Option.some('body\n'));
    assert.deepStrictEqual(simpleCommandTexts(result.script), [['cat'], ['echo', 'x\ny'], ['echo', 'after']]);
  });

  it('reads an unquoted heredoc body like double-quoted text, past the tabs <<- strips, and keeps a quoted one literal', () => {
    const source = 'cat <<EOF; cat <<-END; cat <<\'RAW\'\n"$(id)" \\$HOME\\"`ls`\nEOF\n\t$X\nEND\n$(id)\nRAW';
    const commands = Array.filter(commandsOf(parse(source).script), Schema.is(SimpleCommand));
    const heredocs = Array.filter(Array.flatMap(commands, Struct.get('redirections')), Schema.is(Heredoc));

    const tags = Array.map(heredocs, ({ parts }) => {
      return Array.map(parts, Struct.get('_tag'));
    });

    assert.deepStrictEqual(tags, [['Literal', 'CommandSubstitution', 'Literal', 'Escaped', 'Literal', 'Literal', 'Literal', 'CommandSubstitution', 'Literal'], ['Parameter', 'Literal'], ['Literal']]);
    assert.deepStrictEqual(textsAt(source, Array.flatMap(heredocs, Struct.get('parts'))), ['"', '$(id)', '" ', '\\$', 'HOME', '\\', '"', '`ls`', '\n', '$X', '\n', '$(id)\n']);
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

  it('gives the nodes inside a backtick pair the spans of their text, past the escapes the pair removes', () => {
    const source = 'echo `printf \\$HOME \\`date \\\\\\$x\\` end`';
    const inner = firstSubstitution(firstSimple(source).words).script;
    const nested = commandsOf(firstSubstitution(simpleWords(inner)).script);

    assert.deepStrictEqual(textsAt(source, simpleWords(inner)), ['printf', '\\$HOME', '\\`date \\\\\\$x\\`', 'end']);
    assert.deepStrictEqual(textsAt(source, nested), ['date \\\\\\$x']);
  });

  it('skips comments and joins lines a backslash continues', () => {
    assert.deepStrictEqual(textsOf(firstSimple('# note\ngit \\\npush # trailing').words), ['git', 'push']);
  });

  it('reads reserved words as plain words outside the command position and when quoted', () => {
    assert.deepStrictEqual(textsOf(firstSimple("echo if then fi; 'if' x").words), ['echo', 'if', 'then', 'fi']);
    assert.strictEqual(parse("'if' x")._tag, 'Parsed');
  });
});

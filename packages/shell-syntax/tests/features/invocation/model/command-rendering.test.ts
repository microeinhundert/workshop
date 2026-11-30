import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Array, Duration, Option, pipe, Predicate, Redacted, Result, Schema, String, Struct } from 'effect';
import { ChildProcess, CommandLine } from 'effect/process';

import { displayCommand, requireCommandLine, standardCommands } from '#src/features/invocation/model/command-rendering.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { Parsed } from '#src/features/syntax/model/parse-result.ts';
import { SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * Words a shell command can hold: any text without a NUL character, which no command line can carry.
 */
const ShellWords = Schema.NonEmptyArray(
  Schema.String.pipe(
    Schema.check(
      Schema.makeFilter((word: string) => {
        return !pipe(word, String.includes('\u0000'));
      }),
    ),
  ),
);

/**
 * The options every command of these tests is built with.
 */
const OPTIONS: ChildProcess.CommandOptions = {
  forceKillAfter: Duration.seconds(1),
  stdin: 'ignore',
};

/**
 * The words of the one simple command a text parses to, or nothing when it parses to anything else.
 */
const parsedWords = (source: string): Option.Option<readonly string[]> => {
  const result = parse(source);

  return pipe(
    Option.liftPredicate(result, Schema.is(Parsed)),
    Option.flatMap(({ script }) => {
      return Option.liftPredicate(script.statements, Predicate.isTupleOf(1));
    }),
    Option.flatMap(([statement]) => {
      return Option.liftPredicate(statement.body.pipelines, Predicate.isTupleOf(1));
    }),
    Option.flatMap(([pipeline]) => {
      return Option.liftPredicate(pipeline.commands, Predicate.isTupleOf(1));
    }),
    Option.map(Array.headNonEmpty),
    Option.filter(Schema.is(SimpleCommand)),
    Option.filter(({ assignments }) => {
      return Array.isReadonlyArrayEmpty(assignments);
    }),
    Option.map(({ words }) => {
      return Array.map(words, wordText);
    }),
  );
};

describe('command rendering', () => {
  it.prop(
    'parsing the command line CommandLine.join writes for some words gives the words back',
    {
      words: ShellWords,
    },
    ({ words }) => {
      const line = Result.getOrThrow(CommandLine.join(words));

      assert.deepStrictEqual(parsedWords(line), Option.some(words));
    },
  );

  it('renders a command and a pipe as a command line that runs it', () => {
    const pipeline = ChildProcess.pipeTo(ChildProcess.make('git', ['log', '--format=%s'], OPTIONS), ChildProcess.make('grep', ["don't"], OPTIONS), {
      from: 'all',
    });

    assertSuccess(requireCommandLine(pipeline), globalThis.String.raw`git log '--format=%s' |& grep 'don'\''t'`);
    assert.deepStrictEqual(
      Array.map(standardCommands(pipeline), ({ command }) => {
        return command;
      }),
      ['git', 'grep'],
    );
  });

  it('cannot render a word with a NUL character', () => {
    const rendered = requireCommandLine(ChildProcess.make('echo', ['a\u0000b'], OPTIONS));

    assertFailure(Result.mapError(rendered, Struct.get('reason')), 'NulCharacter');
  });

  it('displays a command for a message, redacting secrets and escaping control characters', () => {
    const command = ChildProcess.make('curl', ['-H', Redacted.make('Authorization: token'), 'a\nb'], OPTIONS);

    assert.strictEqual(displayCommand(command), globalThis.String.raw`curl -H <redacted> 'a\nb'`);
    assert.strictEqual(displayCommand(ChildProcess.pipeTo(command, ChildProcess.make('jq', OPTIONS))), globalThis.String.raw`curl -H <redacted> 'a\nb' | jq`);
  });
});

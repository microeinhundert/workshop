import { assert, describe, it } from '@effect/vitest';
import { Array, pipe, String } from 'effect';

import { argvsOf, summarize } from '#tests/helpers/invocation-summary.ts';

/**
 * The command lines a text runs, as `displayCommand` writes them.
 */
const commandsOf = (source: string) => {
  return Array.map(summarize(source), ({ command }) => {
    return command;
  });
};

/**
 * The command lines a text runs with the backtick withheld.
 */
const commandsWithheld = (source: string) => {
  return Array.map(
    summarize(source, {
      backticks: 'text',
    }),
    ({ command }) => {
      return command;
    },
  );
};

describe('invocations', () => {
  describe('anchors a command only at a command start (lib.sh command anchor)', () => {
    it('an env- and sudo-prefixed command still matches at its start', () => {
      assert.deepStrictEqual(summarize('CI=1 sudo git push'), [
        {
          command: 'git push',
          cwd: '/work/repo',
          wrappers: ['command: sudo'],
        },
      ]);
    });

    it.each([
      {
        source: 'git commit -m "run git push"',
      },
      {
        source: "git commit -m 'run git push'",
      },
    ])('a quoted mention inside another command never matches: $source', ({ source }) => {
      assert.deepStrictEqual(commandsOf(source), [pipe(source, String.replaceAll('"', "'"))]);
    });

    it.each([
      {
        source: 'for f in a b; do git push; done',
      },
      {
        source: 'if true; then git push; fi',
      },
      {
        source: 'while false; do git push; done',
      },
      {
        source: 'until true; do git push; done',
      },
      {
        source: 'case $x in a) git push;; esac',
      },
    ])('a command after do or then matches: $source', ({ source }) => {
      assert.include(commandsOf(source), 'git push');
    });

    it.each([
      {
        source: "zsh -ic 'git push'",
        wrapper: 'script: zsh -ic',
      },
      {
        source: 'sh -c "git push"',
        wrapper: 'script: sh -c',
      },
      {
        source: "bash -lc 'git push'",
        wrapper: 'script: bash -lc',
      },
      {
        source: "zsh -i -c 'git push'",
        wrapper: 'script: zsh -i -c',
      },
    ])('a command inside $wrapper matches', ({ source, wrapper }) => {
      assert.deepStrictEqual(summarize(source), [
        {
          command: 'git push',
          cwd: '/work/repo',
          wrappers: [wrapper],
        },
      ]);
    });

    it('a jq object filter anchors nothing', () => {
      assert.deepStrictEqual(commandsOf("cat f | jq '.a | {git push}'"), ["cat f | jq '.a | {git push}'"]);
    });
  });

  describe('reads a pipe only where the shell does (lib.sh escaped pipe)', () => {
    it('an escaped pipe is not a command boundary', () => {
      assert.deepStrictEqual(argvsOf(globalThis.String.raw`grep -nE "have jq\|git push"`), [['grep', '-nE', globalThis.String.raw`have jq\|git push`]]);
      assert.deepStrictEqual(argvsOf(globalThis.String.raw`echo a \| git push`), [['echo', 'a', '|', 'git', 'push']]);
    });

    it('a real pipe is a command boundary', () => {
      assert.deepStrictEqual(commandsOf('ls | git push'), ['ls | git push']);
    });

    it('an even run of backslashes leaves the pipe a boundary, an odd run escapes it', () => {
      assert.deepStrictEqual(argvsOf(globalThis.String.raw`echo a\\| git push`), [
        ['echo', 'a\\'],
        ['git', 'push'],
      ]);
      assert.deepStrictEqual(argvsOf(globalThis.String.raw`echo a\\\| git push`), [['echo', globalThis.String.raw`a\|`, 'git', 'push']]);
    });
  });

  describe('lets the caller withhold the backtick (lib.sh withheld backtick)', () => {
    it('a backticked mention is inert when the backtick is withheld and runs when nothing is withheld', () => {
      const source = 'echo "run `git push` first"';

      assert.deepStrictEqual(commandsWithheld(source), ["echo 'run `git push` first'"]);
      assert.deepStrictEqual(commandsOf(source), ['git push', "echo 'run `git push` first'"]);
    });

    it('a $(…) substitution is anchored even with the backtick withheld', () => {
      assert.deepStrictEqual(commandsWithheld('echo "$(git push)"'), ['git push', "echo '$(git push)'"]);
    });

    it('the withheld backtick loses a real backtick substitution', () => {
      assert.deepStrictEqual(commandsWithheld('echo `git push`'), ["echo '`git' 'push`'"]);
    });
  });

  describe('keeps narrated prose inert (lib.sh do and then cost)', () => {
    it('a narrated "; then <cmd>" inside a quoted commit message no longer matches, unlike the reference', () => {
      assert.deepStrictEqual(commandsOf('git commit -m "fix it; then git push"'), ["git commit -m 'fix it; then git push'"]);
    });
  });

  describe('gives each invocation its own arguments (lib.sh invocation_arguments)', () => {
    it('the slice ends at the next command', () => {
      assert.deepStrictEqual(commandsOf('git push --force; ls -la'), ['git push --force', 'ls -la']);
    });

    it('the slice ends at the newline', () => {
      assert.deepStrictEqual(commandsOf('git push --force\nls -la'), ['git push --force', 'ls -la']);
    });

    it('the slice starts where the command starts, not at the first push', () => {
      assert.deepStrictEqual(commandsOf('echo push && git push origin'), ['echo push', 'git push origin']);
    });

    it('a command ending at the end of the line or on a separator has no further arguments', () => {
      assert.deepStrictEqual(commandsOf('git push;'), ['git push']);
      assert.deepStrictEqual(commandsOf('git push'), ['git push']);
    });
  });
});

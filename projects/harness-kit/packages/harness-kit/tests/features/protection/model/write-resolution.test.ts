import { assert, describe, it } from '@effect/vitest';
import { parse, type Script, type Word } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, Predicate, Result } from 'effect';

import { lineBindings } from '#src/features/protection/model/line-bindings.ts';
import { isPattern, knownValues, requireTextValue, requireWordValue, resolvePath } from '#src/features/protection/model/write-resolution.ts';

/**
 * The environment of the hook the tests trust: the project and home folders.
 */
const TRUSTED = {
  CLAUDE_PROJECT_DIR: '/work',
  HOME: '/home/agent',
};

/**
 * The last word of the last command of a script, which the tests make the target they resolve.
 */
const lastWord = (script: Script): Word => {
  const words = Array.flatMap(script.statements, ({ body }) => {
    return Array.flatMap(body.pipelines, ({ commands }) => {
      return Array.flatMap(commands, (command) => {
        if (!Predicate.isTagged(command, 'SimpleCommand')) {
          return [];
        }

        return command.words;
      });
    });
  });

  return Option.getOrThrow(Array.last(words));
};

/**
 * What the last word of a command line resolves to, as the guards resolve a write target there: its text, or `?` and
 * why not.
 */
const resolvedLast = (line: string) => {
  const { script } = parse(line);

  return Result.match(requireWordValue(lastWord(script), knownValues(lineBindings(script), TRUSTED)), {
    onFailure: (why) => {
      return `? ${why}`;
    },
    onSuccess: (text) => {
      return text;
    },
  });
};

describe('write-resolution', () => {
  describe('requireWordValue', () => {
    it.each([
      {
        line: 'echo notes/out.txt',
        want: 'notes/out.txt',
      },
      {
        line: 'echo "$HOME/x" ~/y',
        want: '/home/agent/y',
      },
      {
        line: 'd=out; echo "$d/x"',
        want: 'out/x',
      },
      {
        line: `d=out; e=$d/sub; echo "\${e}/x"`,
        want: 'out/sub/x',
      },
      {
        line: 'HOME=/tmp; echo ~/x',
        want: '/tmp/x',
      },
    ])('resolves $line', ({ line, want }) => {
      assert.strictEqual(resolvedLast(line), want);
    });

    it.each([
      {
        line: 'echo "$(mktemp)"',
        why: 'is a command substitution',
      },
      {
        line: 'echo "$d/x"',
        why: '`$d` holds no value harness-kit can read off the line; write the path out',
      },
      {
        line: `d=out; echo "\${d:0}"`,
        why: 'applies an operator to a variable',
      },
      {
        line: 'd=a; d=b; echo "$d"',
        why: '`$d` holds no value harness-kit can read off the line; write the path out',
      },
      {
        line: 'echo "$d"; d=out',
        why: '`$d` holds no value harness-kit can read off the line; write the path out',
      },
      {
        line: "d='a b'; echo $d",
        why: '`$d` holds no value harness-kit can read off the line; write the path out',
      },
      {
        line: 'if true; then d=a; fi; echo "$d"',
        why: '`$d` holds no value harness-kit can read off the line; write the path out',
      },
      {
        line: 'echo ~root/x',
        why: 'starts with a `~` form harness-kit does not expand',
      },
      {
        line: 'echo "$((1 + 2))"',
        why: 'is arithmetic',
      },
    ])('leaves $line unresolved: $why', ({ line, why }) => {
      assert.match(resolvedLast(line), /^\? /u);
      assert.include(resolvedLast(line), why);
    });
  });

  describe('requireTextValue', () => {
    it('resolves plain references to known variables and a leading ~, and nothing else', () => {
      const { script } = parse('d=out; true');
      const lookup = knownValues(lineBindings(script), TRUSTED);

      assert.deepStrictEqual(requireTextValue(`$d/\${d}/x`, lookup, 100), Result.succeed('out/out/x'));
      assert.deepStrictEqual(requireTextValue('~/x', lookup, 100), Result.succeed('/home/agent/x'));
      assert.deepStrictEqual(requireTextValue('$d/x', lookup, 0), Result.fail('`$d` holds no value harness-kit can read off the line; write the path out'));
      assert.deepStrictEqual(requireTextValue(`\${d:0}`, lookup, 100), Result.fail(`\`\${d:0}\` holds an expansion`));
      assert.deepStrictEqual(requireTextValue('`id`', lookup, 100), Result.fail('``id`` holds an expansion'));
    });
  });

  describe('isPattern', () => {
    it.each([
      {
        path: '/work/dist/*.js',
        want: true,
      },
      {
        path: '/work/a?.txt',
        want: true,
      },
      {
        path: '/work/[ab].txt',
        want: true,
      },
      {
        path: '/work/{a,b}.txt',
        want: true,
      },
      {
        path: '/work/file{1..3}.txt',
        want: true,
      },
      {
        path: '[',
        want: false,
      },
      {
        path: '/work/{}.txt',
        want: false,
      },
    ])('$path: $want', ({ path, want }) => {
      assert.strictEqual(isPattern(path), want);
    });
  });

  describe('resolvePath', () => {
    it('joins a relative path onto its folder and normalises . and ..', () => {
      assert.strictEqual(resolvePath('/work/sub', '../x/y/z'), '/work/x/y/z');
      assert.strictEqual(resolvePath('/work', '/etc/hosts'), '/etc/hosts');
    });
  });
});

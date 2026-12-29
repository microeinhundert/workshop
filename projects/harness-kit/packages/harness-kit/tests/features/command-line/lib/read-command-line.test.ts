import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, pipe, String, Struct } from 'effect';

import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookInputOf, postToolUseEdit, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { capturedLogs } from '#tests/helpers/captured-logs.ts';
import { expectCommands, expectReading, expectWrites, readingAt, readingOf, UNKNOWN } from '#tests/helpers/read-command-lines.ts';

/**
 * The reading of a call that runs no command line.
 */
const NOTHING_READ = {
  commands: [],
  isComplete: true,
  writes: [],
};

/**
 * The reading of a line that was not read.
 */
const NOT_READ = {
  ...NOTHING_READ,
  isComplete: false,
};

describe('readCommandLine', () => {
  it.effect('gives the commands a Bash call runs, each with its program, its arguments and its folder', () => {
    return expectReading(preToolUse('cd src && /usr/bin/git add "$FILE"'), {
      commands: [
        {
          args: [
            {
              text: 'src',
              value: Option.some('src'),
            },
          ],
          folder: Option.some('/work/repository'),
          program: Option.some('cd'),
          wrappers: [],
        },
        {
          args: [
            {
              text: 'add',
              value: Option.some('add'),
            },
            {
              text: '$FILE',
              value: Option.none(),
            },
          ],
          folder: Option.some('/work/repository/src'),
          program: Option.some('git'),
          wrappers: [],
        },
      ],
      isComplete: true,
      writes: [],
    });
  });

  it.effect('names what a command stands behind, outermost first', () => {
    return Effect.gen(function* () {
      yield* expectCommands("sudo /usr/bin/timeout 5 git push; sh -c 'git push'", ['/work/repository$ [sudo timeout] git push', '/work/repository$ [sh] git push']);
      yield* expectCommands('git ls-files | xargs wc -l', ['/work/repository$ git ls-files', '/work/repository$ [xargs] wc -l']);
    });
  });

  it.effect('says where it does not know a program, an argument or a folder', () => {
    return Effect.gen(function* () {
      yield* expectCommands('$RUN test; rm a* {b,c}; cd "$DIR"; ls', [`/work/repository$ ${UNKNOWN} test`, `${UNKNOWN}$ rm <a*> <{b,c}>`, `${UNKNOWN}$ cd <$DIR>`, `${UNKNOWN}$ ls`]);
      yield* expectCommands('test -d a && cd a; ls', ['/work/repository$ test -d a', '/work/repository$ cd a', `${UNKNOWN}$ ls`]);
      yield* expectCommands("ssh host 'cd /srv; ls'", [`${UNKNOWN}$ [ssh] cd /srv`, `${UNKNOWN}$ [ssh] ls`]);
    });
  });

  it.effect('says where it does not know what bash and zsh read apart', () => {
    return Effect.gen(function* () {
      yield* expectCommands(`B=main; git push origin $B:refs/heads/main \${B}:refs/heads/main $B:develop`, ['/work/repository$ git push origin <$B:refs/heads/main> main:refs/heads/main main:develop']);
      yield* expectCommands('IFS=:; X=a:b; B=main; ls $X "$X" $B:x', ['/work/repository$ ls <$X> a:b <$B:x>']);
      yield* expectWrites('T=v1; ls > "$T[1]"; IFS=1; ls > $T; ls > "$T"', [UNKNOWN, UNKNOWN, '/work/repository/v1']);
    });
  });

  it.effect('gives an absolute folder and path, or none, after a cd to a home folder that is empty or relative', () => {
    return Effect.gen(function* () {
      const relative = yield* readingAt(preToolUse('cd; ls > out'), 'sub');
      const empty = yield* readingAt(preToolUse('cd; ls > out'), '');

      yield* expectWrites('HOME=; cd; ls > out; HOME=sub; cd; ls > out', ['/work/repository/out', '/work/repository/sub/out']);
      assert.deepStrictEqual(relative.writes, [Option.some('/work/repository/sub/out')]);
      assert.deepStrictEqual(empty.writes, [Option.none()]);
    });
  });

  it.effect('reads what a substitution runs, in a backtick pair too', () => {
    return expectCommands('echo `git log` "$(git status)"', ['/work/repository$ git log', '/work/repository$ git status', '/work/repository$ echo <`git log`> <$(git status)>']);
  });

  it.effect("knows the home folder of the hook's environment", () => {
    return expectCommands('cd ~/notes; ls "$HOME"', ['/work/repository$ cd /home/agent/notes', '/home/agent/notes$ ls /home/agent']);
  });

  it.effect('gives the files the redirections of the line write, none for one it does not know', () => {
    return Effect.gen(function* () {
      yield* expectWrites('cd src; ls > out 2>> /tmp/log; { ls; } > "$FILE"', ['/work/repository/src/out', '/tmp/log', UNKNOWN]);
      yield* expectWrites("cat < in 2>&1 > /dev/null; ssh host 'ls > out'; tee copy", []);
    });
  });

  it.effect('knows no folder to start from after the call, which may have left its shell elsewhere', () => {
    return Effect.gen(function* () {
      const { _tag, ...call } = preToolUse('ls > out; cd /srv; ls');
      const after = HookInputSchema.cases.PostToolUse.make(call);

      const { commands, writes } = yield* readingAt(after);

      assert.deepStrictEqual(Array.map(commands, Struct.get('folder')), [Option.none(), Option.none(), Option.some('/srv')]);
      assert.deepStrictEqual(writes, [Option.none()]);
    });
  });

  it.effect('reads the line of a call that failed, with no folder to start from', () => {
    return Effect.gen(function* () {
      const { commands } = yield* readingAt(hookInputOf('PostToolUseFailure'));

      assert.deepStrictEqual(Array.map(commands, Struct.pick(['folder', 'program'])), [
        {
          folder: Option.none(),
          program: Option.some('git'),
        },
      ]);
    });
  });

  it.effect('gives nothing for a call that runs no command line', () => {
    return Effect.gen(function* () {
      yield* expectReading(postToolUseEdit('/work/a.ts'), NOTHING_READ);
      yield* expectReading(hookInputOf('Stop'), NOTHING_READ);
      yield* expectReading(preToolUse(''), NOTHING_READ);
    });
  });

  it.effect('keeps what it read of a line it cannot read to its end, and says so', () => {
    return Effect.gen(function* () {
      const cut = yield* readingOf("git status; echo 'a");
      const nested = yield* readingOf('sh -c "ls \'a"');

      assert.deepStrictEqual(Option.flatMap(Array.head(cut.commands), Struct.get('program')), Option.some('git'));
      assert.isFalse(cut.isComplete);
      assert.isFalse(nested.isComplete);
    });
  });

  it.effect('gives nothing but that it is not complete for a line that costs too much, or nests too deeply', () => {
    return Effect.gen(function* () {
      yield* expectReading(preToolUse(`A=ls; ${pipe('A="$A; $A"; ', String.repeat(25))}eval "$A"`), NOT_READ);
      yield* expectReading(preToolUse(`${pipe('( ', String.repeat(20_000))}ls${pipe(' )', String.repeat(20_000))}`), NOT_READ);
    });
  });

  it.effect('says in the debug log why it read nothing of a line, or of a script in it', () => {
    return Effect.gen(function* () {
      const deep = `${pipe('( ', String.repeat(20_000))}ls${pipe(' )', String.repeat(20_000))}`;
      const line = yield* capturedLogs(readingOf(`${deep}; pwd`));
      const script = yield* capturedLogs(readingOf(`eval '${deep}'; pwd`));
      const remote = yield* capturedLogs(readingOf(`ssh host '${deep}'; pwd`));

      assert.deepStrictEqual([line.value, script.value, remote.value], [NOT_READ, NOT_READ, NOT_READ]);

      assert.deepStrictEqual(
        Array.map([line, script, remote], ({ lines }) => {
          return Array.some(lines, String.includes('command_line_unread'));
        }),
        [true, true, true],
      );
    });
  });

  it.effect('reads a line once for all that ask within a hook call', () => {
    return Effect.gen(function* () {
      const [first, second] = yield* Effect.all([readingOf('ls; ls -l'), readingOf('ls; ls -l')], {
        concurrency: 'unbounded',
      });

      const elsewhere = yield* readingAt(preToolUse('ls; ls -l'), '/home/other');

      assert.strictEqual(second, first);
      assert.notStrictEqual(elsewhere, first);
    });
  });
});

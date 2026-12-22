import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, pipe, Predicate, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { commandLineWalk, possibleWalk } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * What stands for a folder the walk cannot know.
 */
const UNKNOWN = '?';

/**
 * Folders as a test compares them: each once, sorted, `?` for one the walk cannot know.
 */
const named = (folders: readonly Option.Option<string>[]) => {
  return pipe(folders, Array.map(Option.getOrElse(Function.constant(UNKNOWN))), Array.dedupe, Array.sort(String.Order));
};

/**
 * The folders a line started at `TEST_LOCATION` may leave the shell in.
 */
const endsOf = (source: string) => {
  return named(possibleWalk(parse(source).script, TEST_LOCATION).ends);
};

/**
 * The folders the `ls` commands of a line started at `TEST_LOCATION` may run in.
 */
const lsFolders = (source: string) => {
  return pipe(
    possibleWalk(parse(source).script, TEST_LOCATION).invocations,
    Array.filterMap(({ command }) => {
      if (!ChildProcess.isStandardCommand(command) || command.command !== 'ls') {
        return Result.failVoid;
      }

      return Result.succeed(Option.fromUndefinedOr(command.options.cwd));
    }),
    named,
  );
};

/**
 * Whether either walk of an `ls` below the given number of nested `if`s misses a command without saying that it, or the
 * parser, read the line only in part.
 */
const losesCommands = (depth: number) => {
  const parsed = parse(pipe('if a; then ', String.repeat(depth), String.concat('ls'), String.concat(pipe('; fi', String.repeat(depth)))));

  const missing = Array.some([commandLineWalk, possibleWalk], (walk) => {
    const { invocations, partial } = walk(parsed.script, TEST_LOCATION);

    return !partial && invocations.length <= depth;
  });

  return missing && Predicate.isTagged(parsed, 'Parsed');
};

describe('possibleWalk', () => {
  it('follows a part of a list that may not run with and without it', () => {
    assert.deepStrictEqual(lsFolders('D=/srv; check && D=/tmp; cd "$D"; ls'), ['/srv', '/tmp']);
    assert.deepStrictEqual(lsFolders('D=/srv; check || D=/tmp; cd "$D"; ls'), ['/srv', '/tmp']);
    assert.deepStrictEqual(lsFolders('D=/srv; check && D=/tmp && cd "$D" && ls'), ['/tmp']);
    assert.deepStrictEqual(lsFolders('cd /srv; check && cd /tmp; ls'), ['/srv', '/tmp']);
    assert.deepStrictEqual(lsFolders('D=/srv; ! check && D=/tmp; cd "$D"; ls'), ['/srv', '/tmp']);
    assert.deepStrictEqual(lsFolders('D=/srv; D="$(pick)" || D=/tmp; cd "$D"; ls'), ['/tmp', UNKNOWN]);
  });

  it('takes a move to succeed, but for the || that catches its failure', () => {
    assert.deepStrictEqual(endsOf('cd /srv && cd /tmp && ls'), ['/tmp']);
    assert.deepStrictEqual(endsOf('cd /srv; cd /tmp || cd /var'), ['/tmp', '/var']);
    assert.deepStrictEqual(lsFolders('cd /srv; cd /tmp || ls'), ['/srv']);
    assert.deepStrictEqual(endsOf('cd /srv; cd /tmp || exit 1; ls'), ['/tmp']);
    assert.deepStrictEqual(endsOf('cd "$UNSET" && cd /srv; ls'), ['/srv']);
  });

  it('gives no command after one that ends the shell, whose own subshell goes on', () => {
    assert.deepStrictEqual(lsFolders('exit 0; ls'), []);
    assert.deepStrictEqual(lsFolders('(exit 0); ls'), [TEST_LOCATION.cwd]);
  });

  it('follows each branch of an if and each arm of a case on its own', () => {
    assert.deepStrictEqual(lsFolders('if check; then cd /srv; else cd /tmp; fi; ls'), ['/srv', '/tmp']);
    assert.deepStrictEqual(lsFolders('if check; then cd /srv; elif check; then cd /tmp; fi; ls'), ['/srv', '/tmp', TEST_LOCATION.cwd]);
    assert.deepStrictEqual(lsFolders('case $X in a) cd /srv;; *) cd /tmp;; esac; ls'), ['/srv', '/tmp']);
    assert.deepStrictEqual(lsFolders('case $X in a) cd /srv;; esac; ls'), ['/srv', TEST_LOCATION.cwd]);
  });

  it('follows a loop with and without a run of its body, whose variable it does not know', () => {
    assert.deepStrictEqual(lsFolders('while check; do cd /srv; done; ls'), ['/srv', TEST_LOCATION.cwd]);
    assert.deepStrictEqual(lsFolders('until cd /srv; do cd /tmp; done; ls'), ['/srv', '/tmp']);
    assert.deepStrictEqual(lsFolders('D=/srv; for D in /tmp; do :; done; cd "$D"; ls'), ['/srv', UNKNOWN]);
    assert.deepStrictEqual(lsFolders('for ((i = 0; i < 2; i++)); do cd /srv; done; ls'), ['/srv', TEST_LOCATION.cwd]);
    assert.deepStrictEqual(lsFolders('((i++)); ls'), [TEST_LOCATION.cwd]);
  });

  it('keeps a function that moves where a part that may not run removes or redefines it', () => {
    assert.deepStrictEqual(endsOf('go() { cd /srv; }; true || go() { :; }; go'), [TEST_LOCATION.cwd, UNKNOWN]);
    assert.deepStrictEqual(endsOf('go() { cd /srv; }; check && unset -f go; go'), [TEST_LOCATION.cwd, UNKNOWN]);
    assert.deepStrictEqual(endsOf('go() { cd /srv; }; if false; then unset -f go; fi; go'), [TEST_LOCATION.cwd, UNKNOWN]);
    assert.deepStrictEqual(endsOf('go() { cd /srv; }; if test; then :; else go() { :; }; fi; go'), [TEST_LOCATION.cwd, UNKNOWN]);
    assert.deepStrictEqual(endsOf('go() { cd /srv; }; case $X in a) unset -f go;; esac; go'), [TEST_LOCATION.cwd, UNKNOWN]);
    assert.deepStrictEqual(endsOf('go() { cd /srv; }; while check; do unset -f go; done; go'), [TEST_LOCATION.cwd, UNKNOWN]);
    assert.deepStrictEqual(endsOf('go() { cd /srv; }; for x in $L; do unset -f go; done; go'), [TEST_LOCATION.cwd, UNKNOWN]);
    assert.deepStrictEqual(endsOf('go() { cd /srv; }; { unset -f go; }; go'), [TEST_LOCATION.cwd]);
  });

  it('hands a child shell every variable and every function that moves, with what its command sets', () => {
    assert.deepStrictEqual(lsFolders(`export D=/srv; sh -c 'cd "$D"; ls'`), ['/srv']);
    assert.deepStrictEqual(lsFolders(`D=/srv; sh -c 'cd "$D"; ls'`), ['/srv']);
    assert.deepStrictEqual(lsFolders(`D=/srv; D=/tmp sh -c 'cd "$D"; ls'`), ['/tmp']);
    assert.deepStrictEqual(lsFolders(`D=/srv; env D=/tmp sh -c 'cd "$D"; ls'`), ['/tmp']);
    assert.deepStrictEqual(lsFolders(`D=/srv; D="$(pick)" sh -c 'cd "$D"; ls'`), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`echo 'cd "$D"; ls' | D=/srv sh`), ['/srv']);
    assert.deepStrictEqual(lsFolders(`D=/srv; D=/tmp eval 'cd "$D"; ls'`), ['/tmp']);
    assert.deepStrictEqual(lsFolders("go() { cd /srv; }; export -f go; sh -c 'go; ls'"), [UNKNOWN]);
  });

  it('expands the text a shell hands a child before the child reads it', () => {
    assert.deepStrictEqual(lsFolders('D=/srv; sh -c "D=/tmp; cd $D; ls"'), ['/srv']);
    assert.deepStrictEqual(lsFolders('D=/srv; sh -c "D=/tmp; cd \\$D; ls"'), ['/tmp']);
    assert.deepStrictEqual(lsFolders('D=/srv; D=/tmp bash <<EOF\ncd $D; ls\nEOF'), ['/srv']);
    assert.deepStrictEqual(lsFolders("D=/srv; D=/tmp bash <<'EOF'\ncd $D; ls\nEOF"), ['/tmp']);
    assert.deepStrictEqual(lsFolders('D=/srv; echo "D=/tmp; cd $D; ls" | sh'), ['/srv']);
    assert.deepStrictEqual(lsFolders('D=/srv; bash <<< "D=/tmp; cd $D; ls"'), ['/srv']);
    assert.deepStrictEqual(lsFolders('sh -c "cd $UNSET; ls"'), [UNKNOWN]);
  });

  it('sets the variables a declaration assigns', () => {
    assert.deepStrictEqual(endsOf('export D=/srv; cd "$D"'), ['/srv']);
    assert.deepStrictEqual(endsOf('declare -- D=/srv; cd "$D"'), ['/srv']);
    assert.deepStrictEqual(endsOf('typeset -gx D=/srv; cd "$D"'), ['/srv']);
    assert.deepStrictEqual(endsOf('readonly D=/srv E; cd "$D"'), ['/srv']);
    assert.deepStrictEqual(endsOf('N=D; export "$N=/srv"; cd "$D"'), ['/srv']);
    assert.deepStrictEqual(endsOf('export D=~/app; cd "$D"'), [`${TEST_LOCATION.environment.HOME}/app`]);
    assert.deepStrictEqual(endsOf('export D="~/app"; cd "$D"'), [`${TEST_LOCATION.cwd}/~/app`]);
    assert.deepStrictEqual(endsOf('export D=/srv; export D+=/app; cd "$D"'), [UNKNOWN]);
    assert.deepStrictEqual(endsOf('export D="$(pick)"; cd "$D"'), [UNKNOWN]);
    assert.deepStrictEqual(endsOf('D=/srv; export D; declare -f D; cd "$D"'), ['/srv']);
  });

  it('keeps the value before a declaration that may not assign: read-only, local, or under an option it may print or fail by', () => {
    assert.deepStrictEqual(endsOf('D=/srv; readonly D; export D=/tmp; cd "$D"'), ['/srv', '/tmp', UNKNOWN]);
    assert.deepStrictEqual(endsOf('declare -r D=/srv; export D=/tmp; cd "$D"'), ['/srv', '/tmp', UNKNOWN]);
    assert.deepStrictEqual(endsOf('D=/srv; declare -p D=/tmp; cd "$D"'), ['/srv', '/tmp', UNKNOWN]);
    assert.deepStrictEqual(endsOf('D=/srv; local D=/tmp; cd "$D"'), ['/srv', '/tmp', UNKNOWN]);
  });

  it('forgets a value the line may have changed where the walk cannot read it', () => {
    assert.deepStrictEqual(endsOf('D=/srv; read -r D; cd "$D"'), [UNKNOWN]);
    assert.deepStrictEqual(endsOf('D=/srv; printf -v D %s /tmp; cd "$D"'), [UNKNOWN]);
    assert.deepStrictEqual(endsOf('D=/srv; printf %s D; cd "$D"'), ['/srv']);
    assert.deepStrictEqual(endsOf('D=/srv; source env.sh; cd "$D"'), ['/srv', UNKNOWN]);
    assert.deepStrictEqual(endsOf('D=/srv; eval "$SETUP"; cd "$D"'), ['/srv', UNKNOWN]);
    assert.deepStrictEqual(endsOf('D=/srv; export "$(pick)=/tmp"; cd "$D"'), ['/srv', UNKNOWN]);
    assert.deepStrictEqual(endsOf('D=/srv; unset "$(pick)"; cd "$D"'), ['/srv', UNKNOWN]);
  });

  it('reads a variable the line removed as empty, and unknown once an expansion may give it a default', () => {
    assert.deepStrictEqual(endsOf('D=/srv; cd /tmp; unset D; cd "$D"'), ['/tmp']);
    assert.deepStrictEqual(endsOf(`D=/srv; unset D; : "\${D:=/tmp}"; cd "$D"`), [UNKNOWN]);
    assert.deepStrictEqual(endsOf(`D=/srv; : "\${D:=/tmp}"; cd "$D"`), ['/srv']);
    assert.deepStrictEqual(endsOf(`D=/srv; unset D; x=(\${D:=/tmp}); cd "$D"`), [UNKNOWN]);
    assert.deepStrictEqual(endsOf(`D=/srv; unset D; y=$((1 + \${D:=2})); cd "$D"`), [UNKNOWN]);
  });

  it('follows no more than sixteen shells, the last of them knowing only what the rest agree on', () => {
    const forks = pipe(
      Array.range(1, 6),
      Array.map((index) => {
        return `check && V${index}=/tmp/${index};`;
      }),
      Array.join(' '),
    );

    assert.deepStrictEqual(lsFolders(`D=/srv; ${forks} cd "$D"; ls`), ['/srv']);
    assert.include(lsFolders(`${forks} cd "$V1"; ls`), UNKNOWN);
    assert.isAtMost(possibleWalk(parse(`${forks} ls`).script, TEST_LOCATION).invocations.length, 7 * 16);
  });

  it('never throws, as commandLineWalk: at any depth a nested line is read whole, or counts as read in part', () => {
    const lost = Array.filter(Array.range(1, 12), (hundreds) => {
      return losesCommands(hundreds * 100);
    });

    assert.deepStrictEqual(lost, []);
  });

  it('walks nested substitutions once for all shells, and leaves the scripts of wrappers unread past its most commands', () => {
    const forks = 'a && A=1; b && B=1; c && C=1; d && D=1;';

    const substituted = Array.reduce(Array.range(1, 12), 'ls', (inner) => {
      return `${forks} echo $(${inner})`;
    });

    const scripts = Array.join(Array.replicate("sh -c 'ls; ls; ls; ls; ls; ls; ls; ls';", 40), ' ');

    const nested = possibleWalk(parse(substituted).script, TEST_LOCATION);
    const capped = possibleWalk(parse(`${forks} ${scripts}`).script, TEST_LOCATION);

    assert.isAtMost(nested.invocations.length, 12 * 5 * 16 + 16);
    assert.isFalse(nested.partial);
    assert.isAtMost(capped.invocations.length, 2048 + 8);
    assert.isTrue(capped.partial);
  });
});

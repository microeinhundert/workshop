import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe } from 'effect';
import { ChildProcess } from 'effect/process';

import { commandLineWalk, fileRedirections, invocations } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * The derived scripts of a command line started at `TEST_LOCATION`, each as the text of its first statement, its
 * wrappers' first words and whether it runs on a remote host.
 */
const derivedOf = (source: string) => {
  return Array.map(commandLineWalk(parse(source).script, TEST_LOCATION).derived, ({ remote, script, wrappers }) => {
    return {
      remote,
      statements: script.statements.length,
      wrappers: Array.map(wrappers, ({ argv }) => {
        return Array.join(argv, ' ');
      }),
    };
  });
};

/**
 * The folder a command line started at `TEST_LOCATION` leaves the shell in.
 */
const endOf = (source: string) => {
  return commandLineWalk(parse(source).script, TEST_LOCATION).end;
};

/**
 * The folder each command of a command line started at `TEST_LOCATION` runs in, where the walk knows it.
 */
const folders = (source: string) => {
  return Array.map(commandLineWalk(parse(source).script, TEST_LOCATION).invocations, ({ command }) => {
    return pipe(
      Option.liftPredicate(command, ChildProcess.isStandardCommand),
      Option.flatMap(({ options }) => {
        return Option.fromUndefinedOr(options.cwd);
      }),
    );
  });
};

/**
 * The folder the first `ls` of a command line started at `TEST_LOCATION` runs in, where the walk knows it.
 */
const lsFolder = (source: string) => {
  return pipe(
    commandLineWalk(parse(source).script, TEST_LOCATION).invocations,
    Array.findFirst(({ command }) => {
      return ChildProcess.isStandardCommand(command) && command.command === 'ls';
    }),
    Option.flatMap(({ command }) => {
      return pipe(
        Option.liftPredicate(command, ChildProcess.isStandardCommand),
        Option.flatMap(({ options }) => {
          return Option.fromUndefinedOr(options.cwd);
        }),
      );
    }),
  );
};

describe('commandLineWalk', () => {
  it('gives the scripts of sh -c, eval, a heredoc into a shell and ssh, parsed again, with their wrappers', () => {
    assert.deepStrictEqual(derivedOf("sh -c 'a; b'; eval c; bash <<EOF\nd\nEOF\nssh host 'e'"), [
      {
        remote: false,
        statements: 2,
        wrappers: ['sh -c'],
      },
      {
        remote: false,
        statements: 1,
        wrappers: ['eval'],
      },
      {
        remote: false,
        statements: 1,
        wrappers: ['bash'],
      },
      {
        remote: true,
        statements: 1,
        wrappers: ['ssh host'],
      },
    ]);
  });

  it('gives no derived script for a line that runs no script of a wrapper', () => {
    assert.deepStrictEqual(derivedOf('echo "$(date)" > out.txt; bash run.sh'), []);
  });

  it('gives the folder the line leaves the shell in, and none where a move cannot be followed', () => {
    assert.deepStrictEqual(endOf('D=/srv; cd $D/app && ls'), Option.some('/srv/app'));
    assert.deepStrictEqual(endOf('pushd /srv && popd'), Option.some(TEST_LOCATION.cwd));
    assert.deepStrictEqual(endOf('(cd /srv); cd /srv & ssh host "cd /srv"'), Option.some(TEST_LOCATION.cwd));
    assert.deepStrictEqual(endOf('cd "$(pick)"'), Option.none());
    assert.deepStrictEqual(endOf('cd "$UNSET" && cd /srv'), Option.some('/srv'));
  });

  it('follows a move that runs in the current shell: eval, command and builtin', () => {
    assert.deepStrictEqual(endOf("eval 'cd /srv'"), Option.some('/srv'));
    assert.deepStrictEqual(endOf('eval cd /srv'), Option.some('/srv'));
    assert.deepStrictEqual(endOf('command cd /srv'), Option.some('/srv'));
    assert.deepStrictEqual(endOf('builtin cd /srv'), Option.some('/srv'));
    assert.deepStrictEqual(endOf("sh -c 'cd /srv'"), Option.some(TEST_LOCATION.cwd));
  });

  it('loses the folder after a script it cannot read runs in the current shell, and after a function that moves', () => {
    assert.deepStrictEqual(endOf('source env.sh'), Option.none());
    assert.deepStrictEqual(endOf('. ./env.sh'), Option.none());
    assert.deepStrictEqual(endOf('eval "$SETUP"'), Option.none());
    assert.deepStrictEqual(endOf('go() { cd /srv; }; go'), Option.none());
    assert.deepStrictEqual(endOf('go() { cd /srv; }'), Option.some(TEST_LOCATION.cwd));
    assert.deepStrictEqual(endOf('say() { echo hi; }; say'), Option.some(TEST_LOCATION.cwd));
  });

  it('counts a function as one that moves by any move in its body, wherever it was defined', () => {
    assert.deepStrictEqual(endOf('cd /srv; go() { cd /srv; }; cd /tmp; go'), Option.none());
    assert.deepStrictEqual(endOf('back() { pushd /srv; popd; }; back; cd /tmp'), Option.some('/tmp'));
    assert.deepStrictEqual(endOf('go() { eval cd /srv; }; go'), Option.none());
    assert.deepStrictEqual(endOf('go() { cd /srv; }; again() { go; }; cd /tmp; again'), Option.none());
  });

  it('forgets a function that moves once it is redefined without a move or unset', () => {
    assert.deepStrictEqual(endOf('go() { cd /srv; }; go() { echo; }; go'), Option.some(TEST_LOCATION.cwd));
    assert.deepStrictEqual(endOf('go() { cd /srv; }; unset -f go; go'), Option.some(TEST_LOCATION.cwd));
    assert.deepStrictEqual(endOf('go() { cd /srv; }; unset -v go; go'), Option.none());
    assert.deepStrictEqual(endOf('go() { cd /srv; }; { unset -f go; }; go'), Option.some(TEST_LOCATION.cwd));
  });

  it('keeps a function that moves among the movers where a branch that may not run removes or redefines it', () => {
    assert.deepStrictEqual(endOf('go() { cd /srv; }; true || go() { :; }; go'), Option.none());
    assert.deepStrictEqual(endOf('go() { cd /srv; }; check && unset -f go; go'), Option.none());
    assert.deepStrictEqual(endOf('go() { cd /srv; }; if false; then unset -f go; fi; go'), Option.none());
    assert.deepStrictEqual(endOf('go() { cd /srv; }; if test; then :; else go() { :; }; fi; go'), Option.none());
    assert.deepStrictEqual(endOf('go() { cd /srv; }; case $X in a) unset -f go;; esac; go'), Option.none());
    assert.deepStrictEqual(endOf('go() { cd /srv; }; while check; do unset -f go; done; go'), Option.none());
    assert.deepStrictEqual(endOf('go() { cd /srv; }; for x in $L; do unset -f go; done; go'), Option.none());
    assert.deepStrictEqual(endOf('true || go() { cd /srv; }; go'), Option.none());
  });

  it('keeps the folder in a child shell, which the functions of the parent shell do not reach', () => {
    assert.deepStrictEqual(folders("go() { cd /srv; }; sh -c 'go; ls'"), [Option.some(TEST_LOCATION.cwd), Option.some(TEST_LOCATION.cwd), Option.some(TEST_LOCATION.cwd)]);
    assert.deepStrictEqual(folders("go() { cd /srv; }; echo 'go; ls' | sh"), [Option.some(TEST_LOCATION.cwd), Option.some(TEST_LOCATION.cwd), Option.some(TEST_LOCATION.cwd), Option.some(TEST_LOCATION.cwd)]);
  });

  it('keeps a function that moves a mover in a child shell once the line exports it', () => {
    assert.deepStrictEqual(lsFolder("go() { cd /srv; }; export -f go; sh -c 'go; ls'"), Option.none());
    assert.deepStrictEqual(lsFolder("go() { cd /srv; }; declare -fx go; bash -c 'go; ls'"), Option.none());
    assert.deepStrictEqual(lsFolder("set -a; go() { cd /srv; }; sh -c 'go; ls'"), Option.none());
    assert.deepStrictEqual(lsFolder("go() { cd /srv; }; export -f go; echo 'go; ls' | sh"), Option.none());
    assert.deepStrictEqual(lsFolder(`go() { cd /srv; }; export -f "$F"; sh -c 'go; ls'`), Option.none());
    assert.deepStrictEqual(lsFolder("go() { cd /srv; }; declare -f go; sh -c 'go; ls'"), Option.some(TEST_LOCATION.cwd));
  });

  it('gives a child shell only the variables the line exported, its prefixes and those of the starting environment', () => {
    assert.deepStrictEqual(lsFolder(`D=/srv; sh -c 'cd "$D"; ls'`), Option.none());
    assert.deepStrictEqual(lsFolder(`D=/srv; declare D; sh -c 'cd "$D"; ls'`), Option.none());
    assert.deepStrictEqual(lsFolder(`D=/srv; export D; sh -c 'cd "$D"; ls'`), Option.some('/srv'));
    assert.deepStrictEqual(lsFolder(`D=/srv; export -n D; sh -c 'cd "$D"; ls'`), Option.some('/srv'));
    assert.deepStrictEqual(lsFolder(`export D=/srv; sh -c 'cd "$D"; ls'`), Option.some('/srv'));
    assert.deepStrictEqual(lsFolder(`declare -x D=/srv; sh -c 'cd "$D"; ls'`), Option.some('/srv'));
    assert.deepStrictEqual(lsFolder(`set -a; D=/srv; sh -c 'cd "$D"; ls'`), Option.some('/srv'));
    assert.deepStrictEqual(lsFolder(`set -euo allexport; D=/srv; sh -c 'cd "$D"; ls'`), Option.some('/srv'));
    assert.deepStrictEqual(lsFolder(`set -o pipefail -a; D=/srv; sh -c 'cd "$D"; ls'`), Option.some('/srv'));
    assert.deepStrictEqual(lsFolder(`set -o allexport; D=/srv; echo 'cd "$D"; ls' | sh`), Option.some('/srv'));
    assert.deepStrictEqual(lsFolder(`source env.sh; D=/srv; sh -c 'cd "$D"; ls'`), Option.some('/srv'));
    assert.deepStrictEqual(lsFolder(`D=/srv; export "$N"; sh -c 'cd "$D"; ls'`), Option.some('/srv'));
    assert.deepStrictEqual(lsFolder(`CLAUDE_PROJECT_DIR=/srv; sh -c 'cd "$CLAUDE_PROJECT_DIR"; ls'`), Option.some('/srv'));
    assert.deepStrictEqual(lsFolder(`D=/srv; D=/tmp sh -c 'cd "$D"; ls'`), Option.some('/tmp'));
    assert.deepStrictEqual(lsFolder(`D=/srv; D=/tmp bash <<'EOF'\ncd "$D"; ls\nEOF`), Option.some('/tmp'));
    assert.deepStrictEqual(lsFolder(`D=/srv; ( cd "$D"; ls )`), Option.some('/srv'));
  });

  it('sets the variables export, declare, typeset and readonly assign', () => {
    assert.deepStrictEqual(endOf('export D=/srv; cd "$D"'), Option.some('/srv'));
    assert.deepStrictEqual(endOf('declare -- D=/srv; cd "$D"'), Option.some('/srv'));
    assert.deepStrictEqual(endOf('readonly D=/srv E; cd "$D"'), Option.some('/srv'));
    assert.deepStrictEqual(endOf('typeset -r D=/srv; cd "$D"'), Option.some('/srv'));
    assert.deepStrictEqual(endOf('export CLAUDE_PROJECT_DIR=/srv; cd "$CLAUDE_PROJECT_DIR"'), Option.some('/srv'));
    assert.deepStrictEqual(endOf('export D=/srv; export D+=/app; cd "$D"'), Option.none());
    assert.deepStrictEqual(endOf('export D="$(pick)"; cd "$D"'), Option.none());
  });

  it('follows an eval whose words it knows the values of', () => {
    assert.deepStrictEqual(endOf('D=/srv; eval "cd $D"'), Option.some('/srv'));
    assert.deepStrictEqual(endOf('eval "cd ~/app"'), Option.some(`${TEST_LOCATION.environment.HOME}/app`));
    assert.deepStrictEqual(endOf('eval "cd $(pick)"'), Option.none());
    assert.deepStrictEqual(endOf('X="cd /srv"; eval $X'), Option.some('/srv'));
    assert.deepStrictEqual(folders('X="cd /srv"; eval "$X"; ls'), [Option.some(TEST_LOCATION.cwd), Option.some('/srv')]);
  });

  it('walks nested function definitions in time that grows with their depth, not exponentially', () => {
    const nested = Array.reduce(Array.range(1, 40), ':', (body, depth) => {
      return `f${depth}() { ${body}; }`;
    });

    assert.deepStrictEqual(endOf(nested), Option.some(TEST_LOCATION.cwd));
  });

  it('runs a command after a function that moves, or behind env -C with an expansion, in no known folder', () => {
    assert.deepStrictEqual(folders('go() { cd /srv; }; go; ls'), [Option.some(TEST_LOCATION.cwd), Option.some(TEST_LOCATION.cwd), Option.none()]);
    assert.deepStrictEqual(folders('env -C "$X" ls'), [Option.none()]);
  });

  it('says whether a script a wrapper runs could be read only in part', () => {
    assert.isTrue(commandLineWalk(parse("bash -c 'if true; then'").script, TEST_LOCATION).partial);
    assert.isFalse(commandLineWalk(parse("bash -c 'ls'").script, TEST_LOCATION).partial);
    assert.isFalse(commandLineWalk(parse("ssh host 'if true; then'").script, TEST_LOCATION).partial);
  });

  it('finds what invocations and fileRedirections find, in one walk', () => {
    const script = parse("cd sub && sh -c 'echo a > one.txt'").script;
    const walked = commandLineWalk(script, TEST_LOCATION);

    assert.deepStrictEqual(walked.invocations, invocations(script, TEST_LOCATION));
    assert.deepStrictEqual(walked.redirections, fileRedirections(script, TEST_LOCATION));
  });
});

import { assert, describe, it } from '@effect/vitest';
import { Array, pipe } from 'effect';

import type { Location } from '#src/features/invocation/model/invocation.ts';
import { TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';
import { endsOf, lsFolders, UNKNOWN, walked } from '#tests/helpers/possible-folders.ts';

/**
 * Where a line starts when the hook knows no home folder.
 */
const HOMELESS: Location = {
  cwd: TEST_LOCATION.cwd,
  environment: {},
};

/**
 * Four parts of a line that may not run, each setting a variable of its own: sixteen shells.
 */
const SIXTEEN_SHELLS = 'a && A=1; b && B=1; c && C=1; d && D=1;';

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

  it('takes a move that moves nothing for one that fails, which skips what follows &&', () => {
    assert.deepStrictEqual(endsOf('popd && cd /srv; ls'), ['/srv', TEST_LOCATION.cwd]);
    assert.deepStrictEqual(endsOf('pushd /tmp; popd && cd /srv; ls'), ['/srv']);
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

    assert.deepStrictEqual(lsFolders(`F=/srv; ${forks} cd "$F"; ls`), ['/srv']);
    assert.include(lsFolders(`${forks} cd "$V1"; ls`), UNKNOWN);
    assert.isAtMost(walked(`${forks} ls`).invocations.length, 7 * 16);
  });

  it('keeps what the shells past sixteen differ in as unknown: a variable, a folder, a function that moves', () => {
    assert.deepStrictEqual(lsFolders(`F=/srv; ${SIXTEEN_SHELLS} e && F=/tmp; cd "$F"; ls`), ['/tmp', UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`cd /srv; ${SIXTEEN_SHELLS} e && cd /tmp; ls`), ['/tmp', UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`go() { cd /srv; }; ${SIXTEEN_SHELLS} e && unset -f go; go; ls`), [TEST_LOCATION.cwd, UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`F=/srv; ${SIXTEEN_SHELLS} e && readonly F; export F=/tmp; cd "$F"; ls`), ['/srv', '/tmp', UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`cd /srv; cd /var; ${SIXTEEN_SHELLS} e && cd /tmp && cd /var; cd -; ls`), ['/tmp', UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`pushd /srv; pushd /tmp; ${SIXTEEN_SHELLS} e || { popd; popd; pushd /var; pushd /tmp; }; popd; ls`), ['/srv', UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`F=/srv; ${SIXTEEN_SHELLS} e || readonly F; export F=/tmp; cd "$F"; ls`), ['/tmp', UNKNOWN]);
  });

  it('settles the folder again with a move to one it knows, after what it cannot read', () => {
    assert.deepStrictEqual(endsOf('source env.sh && cd /srv && ls'), ['/srv']);
    assert.deepStrictEqual(endsOf('eval "$(pick)" && cd /srv && ls'), ['/srv']);
    assert.deepStrictEqual(endsOf('go() { cd "$1"; }; go x && cd /srv && ls'), ['/srv']);
    assert.deepStrictEqual(endsOf('source env.sh || cd /srv'), ['/srv', UNKNOWN]);
    assert.deepStrictEqual(endsOf('source env.sh && ls'), [UNKNOWN]);
  });

  it('places a command in the folder a wrapper names, a home folder expanded only where the shell expands it', () => {
    assert.deepStrictEqual(lsFolders('env -C ~/app ls'), [`${TEST_LOCATION.environment.HOME}/app`]);
    assert.deepStrictEqual(lsFolders('sudo -D ~/app ls'), [`${TEST_LOCATION.environment.HOME}/app`]);
    assert.deepStrictEqual(lsFolders('env -C ~/app ls', HOMELESS), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('env -C "~/app" ls'), [`${TEST_LOCATION.cwd}/~/app`]);
    assert.deepStrictEqual(lsFolders('env -C "$UNSET" ls'), [UNKNOWN]);
  });

  it('runs on after an exit behind a wrapper, which ends no shell of the line', () => {
    assert.deepStrictEqual(lsFolders('env exit 0; ls'), [TEST_LOCATION.cwd]);
  });

  it('takes only an unquoted * of a case for one that matches every word', () => {
    assert.deepStrictEqual(lsFolders('F=/srv; case $X in "*") F=/tmp;; esac; cd "$F"; ls'), ['/srv', '/tmp']);
    assert.deepStrictEqual(lsFolders('F=/srv; case $X in \'*\') F=/tmp;; esac; cd "$F"; ls'), ['/srv', '/tmp']);
    assert.deepStrictEqual(lsFolders('F=/srv; case $X in \\*) F=/tmp;; esac; cd "$F"; ls'), ['/srv', '/tmp']);
    assert.deepStrictEqual(lsFolders('F=/srv; case $X in a|*) F=/tmp;; esac; cd "$F"; ls'), ['/tmp']);
    assert.deepStrictEqual(lsFolders('F=/srv; case $X in a*) F=/tmp;; esac; cd "$F"; ls'), ['/srv', '/tmp']);
  });

  it('hands a child shell a value it cannot know as unknown, whatever its text holds', () => {
    assert.deepStrictEqual(lsFolders(`F=<(pick) sh -c 'cd "$F"; ls'`), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`F=~/app sh -c 'cd "$F"; ls'`, HOMELESS), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`F=/srv; F+=/app sh -c 'cd "$F"; ls'`), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`env F="$UNSET" sh -c 'cd "$F"; ls'`), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`env F=<(pick) sh -c 'cd "$F"; ls'`), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`env F=~/app sh -c 'cd "$F"; ls'`, HOMELESS), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`echo 'cd "$F"; ls' | F=<(pick) sh`), [UNKNOWN]);
  });

  it('hands a child shell a value it knows, a $ of its own and a home folder included', () => {
    assert.deepStrictEqual(lsFolders(`F='/srv/$x' sh -c 'cd "$F"; ls'`), ['/srv/$x']);
    assert.deepStrictEqual(lsFolders(`env F='/srv/$x' sh -c 'cd "$F"; ls'`), ['/srv/$x']);
    assert.deepStrictEqual(lsFolders(`env F=~/app sh -c 'cd "$F"; ls'`), [`${TEST_LOCATION.environment.HOME}/app`]);
    assert.deepStrictEqual(lsFolders(`F=/srv; G=$F env H=$F sh -c 'cd "$G"; ls; cd "$H"; ls'`), ['/srv']);
    assert.deepStrictEqual(lsFolders(`echo 'cd "$F"; ls' | env F=/srv sh`), ['/srv']);
  });

  it('hands a child shell the last of the values env gives a variable', () => {
    assert.deepStrictEqual(lsFolders(`env F=/srv F=/tmp sh -c 'cd "$F"; ls'`), ['/tmp']);
    assert.deepStrictEqual(lsFolders(`env F="~/app" F=~/app sh -c 'cd "$F"; ls'`), [`${TEST_LOCATION.environment.HOME}/app`]);
    assert.deepStrictEqual(lsFolders(`env F=~/app F="~/app" sh -c 'cd "$F"; ls'`), [`${TEST_LOCATION.cwd}/~/app`]);
  });
});

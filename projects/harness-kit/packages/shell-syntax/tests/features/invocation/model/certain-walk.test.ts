import { assert, describe, it } from '@effect/vitest';
import { Array, Function, MutableRef, Option, pipe, String, Struct } from 'effect';

import { certainWalk } from '#src/features/invocation/model/certain-walk.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { limitReached, makeMeter } from '#src/features/syntax/model/work-meter.ts';
import { certainly, commandsOf, filesOf, lsFolders, UNKNOWN } from '#tests/helpers/certain-lines.ts';

/**
 * A start of which nothing is known.
 */
const NOWHERE = {
  cwd: Option.none<string>(),
  home: Option.none<string>(),
};

/**
 * Work no line of these tests spends.
 */
const PLENTY = 1_000_000_000;

/**
 * How long a line may take before its test fails: far above what it takes, so that a busy machine does not fail it, and
 * far below what a reading takes that goes over the line again for each of its characters.
 */
const PATIENCE = 5000;

/**
 * The work the walk of a line takes.
 */
const costOf = (line: string) => {
  const meter = makeMeter({
    isTimeUp: Function.constFalse,
    work: PLENTY,
  });

  certainWalk(parse(line).script, NOWHERE, meter);

  return PLENTY - MutableRef.get(meter.left);
};

/**
 * The work the walk of a line of the given number of moves, each with a command after it, takes.
 */
const walkCost = (count: number) => {
  return costOf(pipe('cd src && ls "$D"; ', String.repeat(count)));
};

/**
 * The work the walk of a line takes that sets ten thousand separators, before a word of the given number of variables.
 */
const splitCost = (count: number) => {
  return costOf(`IFS=${pipe('.', String.repeat(10_000))}; X=a; ls ${pipe('$X', String.repeat(count))}`);
};

describe('certainWalk', () => {
  it('gives each command once, with its folder, its words and what it stands behind', () => {
    assert.deepStrictEqual(commandsOf('git push'), ['/work/repo$ git push']);
    assert.deepStrictEqual(commandsOf('cd src && npm run -s test | tail -5'), ['/work/repo$ cd src', '/work/repo/src$ npm run -s test', '/work/repo/src$ tail -5']);
    assert.deepStrictEqual(commandsOf('sudo timeout 5 git push'), ['/work/repo$ [sudo timeout] git push']);
    assert.deepStrictEqual(commandsOf("bash -c 'cd src; ls'"), ['/work/repo$ [bash] cd src', '/work/repo/src$ [bash] ls']);
    assert.deepStrictEqual(commandsOf('echo "$(git log)" > out'), ['/work/repo$ git log', '/work/repo$ echo <$(git log)>']);
    assert.deepStrictEqual(commandsOf('ls; exit 1; ls'), ['/work/repo$ ls', '/work/repo$ exit 1']);
    assert.deepStrictEqual(commandsOf('D=/srv'), []);
  });

  it('gives a command of a pipe only the wrappers of its own', () => {
    assert.deepStrictEqual(commandsOf('git ls-files | xargs wc -l | sudo tee log'), ['/work/repo$ git ls-files', '/work/repo$ [xargs] wc -l', '/work/repo$ [sudo] tee log']);
  });

  it('tells the commands of the scripts of one line apart', () => {
    assert.deepStrictEqual(commandsOf("sh -c 'ls' | sh -c 'pwd'; echo date | sh"), ['/work/repo$ [sh] ls', '/work/repo$ [sh] pwd', '/work/repo$ [sh] date', '/work/repo$ echo date']);
    assert.deepStrictEqual(commandsOf("sh -c 'echo ls | sh' | sh"), ['/work/repo$ [sh sh] ls', '/work/repo$ [sh] echo ls', '/work/repo$ sh']);
  });

  it('knows a folder only where every shell the line may leave agrees on it', () => {
    assert.deepStrictEqual(lsFolders('cd /srv; ls'), ['/srv']);
    assert.deepStrictEqual(lsFolders('test -d a && cd /srv; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('test -d a || cd /srv; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('test -d a && cd /srv; cd /srv; ls'), ['/srv']);
    assert.deepStrictEqual(lsFolders('if cd /srv; then ls; else ls; fi; ls'), ['/srv', '/work/repo', UNKNOWN]);
    assert.deepStrictEqual(lsFolders('(cd /srv; ls); ls'), ['/srv', '/work/repo']);
    assert.deepStrictEqual(lsFolders('cd "$DIR"; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('. ./enter.sh; ls'), [UNKNOWN]);
  });

  it('knows a value only where every shell the line may leave agrees on it', () => {
    assert.deepStrictEqual(commandsOf('D=a; test -n "$X" && D=b; rm "$D"'), ['/work/repo$ test -n <$X>', '/work/repo$ rm <$D>']);
    assert.deepStrictEqual(commandsOf('D=a; test -n "$X"; rm "$D"'), ['/work/repo$ test -n <$X>', '/work/repo$ rm a']);
    assert.deepStrictEqual(commandsOf('D=a; . ./set.sh; rm "$D"'), ['/work/repo$ . ./set.sh', '?$ rm <$D>']);
    assert.deepStrictEqual(commandsOf('D=1; ((D=2)); rm "$D"'), ['/work/repo$ rm <$D>']);
    assert.deepStrictEqual(commandsOf('D=1; echo $((D=2)); rm "$D"'), ['/work/repo$ echo <$((D=2))>', '/work/repo$ rm <$D>']);
  });

  it('follows a loop as often as it runs', () => {
    assert.deepStrictEqual(lsFolders('for d in a b; do ls; cd ..; done; ls'), [UNKNOWN, UNKNOWN]);
    assert.deepStrictEqual(lsFolders('while read -r d; do ls; done; ls'), ['/work/repo', '/work/repo']);
    assert.deepStrictEqual(lsFolders('for d in a b; do X="$(date)"; ls; done'), ['/work/repo']);
    assert.deepStrictEqual(lsFolders('A=/a; B=/a; while a; do cd "$A"; ls; A=$B; B=/z; done'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('A=.; while a; do ls; cd "$A"; A=/z; done'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('for ((i = 0; i < 2; i++)); do cd /srv; ls; done; ls'), ['/srv', UNKNOWN]);
  });

  it('knows no folder in the body of a function, nor after a call of one that changes the shell', () => {
    assert.deepStrictEqual(lsFolders('go() { ls; }; ls; go; ls'), [UNKNOWN, '/work/repo', UNKNOWN]);
    assert.deepStrictEqual(lsFolders('go() { cd /srv; }; go; ls'), [UNKNOWN]);
    assert.deepStrictEqual(commandsOf('set_d() { D=b; }; D=a; set_d; rm "$D"'), ['/work/repo$ set_d', '?$ rm <$D>']);
    assert.deepStrictEqual(commandsOf('go() { h() { cd /; }; return; }; go; cd /srv; h; ls ~'), ['?$ cd /', '?$ return', '/work/repo$ go', '?$ cd /srv', '/srv$ h', '?$ ls <~>']);
    assert.deepStrictEqual(lsFolders('while a; do go; ls; go() { cd /; }; done'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders("go() { cd /; }; export -f go; bash -c 'go; echo a; true'; ls"), ['/work/repo']);
  });

  it('knows no folder after a command that may move the shell in a way it does not read', () => {
    assert.deepStrictEqual(lsFolders('"$GO" /srv; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('noglob cd /srv; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('time cd /srv; ls'), ['/srv']);
    assert.deepStrictEqual(lsFolders('builtin cd /srv; ls; command cd /; ls'), ['/srv', UNKNOWN]);
    assert.deepStrictEqual(lsFolders('cd old new; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('cd -q /srv; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('cd -P /srv; ls'), ['/srv']);
    assert.deepStrictEqual(lsFolders('pushd /srv; pushd +1; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('pushd /srv; ls; popd; ls'), ['/srv', '/work/repo']);
    assert.deepStrictEqual(lsFolders('true | cd /srv; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('cd /srv | true; ls'), ['/work/repo']);
  });

  it('knows the folder a wrapper names, and none where it names one in a form it does not read', () => {
    assert.deepStrictEqual(lsFolders('env -C src ls'), []);
    assert.deepStrictEqual(commandsOf('env -C src ls'), ['/work/repo/src$ [env] ls']);
    assert.deepStrictEqual(commandsOf('env -C "$D" ls'), ['?$ [env] ls']);
    assert.deepStrictEqual(commandsOf('env -C s* ls'), ['?$ [env] ls']);
    assert.deepStrictEqual(commandsOf('env --chdir=src ls'), ['?$ [env] ls']);
    assert.deepStrictEqual(commandsOf('sudo -i ls'), ['?$ [sudo] ls']);
    assert.deepStrictEqual(commandsOf("env -C src sh -c 'ls'"), ['/work/repo/src$ [env sh] ls']);
    assert.deepStrictEqual(commandsOf("env --chdir=src sh -c 'ls'"), ['?$ [env sh] ls']);
  });

  it('knows a word only where the program gets it as the one argument the line writes', () => {
    assert.deepStrictEqual(commandsOf('rm a* b? c[12] "d*" e\\*'), ['/work/repo$ rm <a*> <b?> <c[12]> d* e*']);
    assert.deepStrictEqual(commandsOf('rm {a,b} x{1..3} stash@{0} {}'), ['/work/repo$ rm <{a,b}> <x{1..3}> stash@{0} {}']);
    assert.deepStrictEqual(commandsOf('[ -f a ]'), ['/work/repo$ [ -f a ]']);
    assert.deepStrictEqual(commandsOf('rm ~/a ~root/a A=~/a --to=~/a "~/a"'), ['/work/repo$ rm /home/agent/a <~root/a> <A=~/a> --to=~/a ~/a']);
    assert.deepStrictEqual(commandsOf('F=\'a b\'; rm $F "$F" x$F'), ['/work/repo$ rm <$F> a b <x$F>']);
    assert.deepStrictEqual(commandsOf('F=\'*\'; G=; H=a; rm $F $G x$G "$G" $H'), ['/work/repo$ rm <$F> <$G> x  a']);
    assert.deepStrictEqual(commandsOf('rm $X $(ls) `ls` "$1"'), ['/work/repo$ ls', '/work/repo$ ls', '/work/repo$ rm <$X> <$(ls)> <`ls`> <$1>']);
    assert.deepStrictEqual(lsFolders('cd s*; ls'), [UNKNOWN]);
  });

  it('knows the value of a variable only where every shell assigns it the same', () => {
    assert.deepStrictEqual(lsFolders('D=~/a; cd "$D"; ls'), ['/home/agent/a']);
    assert.deepStrictEqual(lsFolders('D=~root; cd "$D"; ls; export D=~root; cd "$D"; ls'), [UNKNOWN, UNKNOWN]);
    assert.deepStrictEqual(commandsOf('D=~/a:~/b; rm "$D"; D=*; rm "$D"'), ['/work/repo$ rm <$D>', '/work/repo$ rm *']);
    assert.deepStrictEqual(commandsOf('A=a; A=b B=$A; rm "$A" "$B"; A=c; A=d rm "$A"'), ['/work/repo$ rm b <$B>', '/work/repo$ rm <$A>']);
    assert.deepStrictEqual(lsFolders('HOME=/x cd; ls'), [UNKNOWN]);
  });

  it('goes on after a return, which ends no script outside a function', () => {
    assert.deepStrictEqual(commandsOf('return; ls'), ['/work/repo$ return', '/work/repo$ ls']);
  });

  it('knows no word a wrapper puts another in place of', () => {
    assert.deepStrictEqual(commandsOf('ls | xargs -I{} cp {} to/{}'), ['/work/repo$ ls', '/work/repo$ [xargs] cp <{}> <to/{}>']);
    assert.deepStrictEqual(commandsOf('ls | xargs -I % cp % to {}'), ['/work/repo$ ls', '/work/repo$ [xargs] cp <%> to <{}>']);
    assert.deepStrictEqual(commandsOf('ls | xargs -0I% cp %/a b'), ['/work/repo$ ls', '/work/repo$ [xargs] cp <%/a> b']);
    assert.deepStrictEqual(commandsOf('parallel gzip {.} ::: a b'), ['/work/repo$ [parallel] gzip <{.}>']);
  });

  it('knows no word behind a wrapper whose cluster of options takes the word after it', () => {
    assert.deepStrictEqual(commandsOf('sudo -nu bob ls; xargs -0I % rm %'), ['/work/repo$ [sudo] <bob> <ls>', '/work/repo$ [xargs] <%> <rm> <%>']);
    assert.deepStrictEqual(commandsOf('sudo -n ls; sudo -ubob ls; xargs -n1 rm'), ['/work/repo$ [sudo] ls', '/work/repo$ [sudo] ls', '/work/repo$ [xargs] rm']);
  });

  it('reads a printed script only where the shell prints it as the line writes it', () => {
    assert.deepStrictEqual(commandsOf("printf 'git push' | sh"), ['/work/repo$ [sh] git push', '/work/repo$ printf git push']);
    assert.deepStrictEqual(commandsOf("printf '%s' ls | sh"), ['/work/repo$ printf %s ls', '/work/repo$ sh']);
    assert.deepStrictEqual(commandsOf("echo 'ls\\npwd' | sh"), ['/work/repo$ echo ls\\npwd', '/work/repo$ sh']);
    assert.deepStrictEqual(commandsOf("bash <(printf 'ls' pwd)"), ['/work/repo$ printf ls pwd', "/work/repo$ bash <<(printf 'ls' pwd)>"]);
  });

  it('knows no variable of the line in the script of another shell, but what the line wrote into it', () => {
    assert.deepStrictEqual(commandsOf('D=/srv; sh -c \'rm "$D"\''), ['/work/repo$ [sh] rm <$D>']);
    assert.deepStrictEqual(commandsOf('D=/srv; sh -c "rm $D"'), ['/work/repo$ [sh] rm /srv']);
    assert.deepStrictEqual(commandsOf('D=/srv sh -c "rm $D"'), ['/work/repo$ [sh] rm <$D>']);
    assert.deepStrictEqual(commandsOf("sh -c 'rm ~/a'"), ['/work/repo$ [sh] rm <~/a>']);
    assert.deepStrictEqual(commandsOf('D=/srv; eval \'rm "$D"\''), ['/work/repo$ [eval] rm /srv']);
    assert.deepStrictEqual(commandsOf('eval "$X"; ls'), ['/work/repo$ [eval] <$X>', '?$ ls']);
  });

  it('knows neither a folder nor a value of the shell on a remote host', () => {
    assert.deepStrictEqual(commandsOf('ssh host \'cd /srv; ls "$PWD"\''), ['?$ [ssh] cd /srv', '?$ [ssh] ls <$PWD>']);
    assert.deepStrictEqual(commandsOf("ssh host 'ls ~'"), ['?$ [ssh] ls <~>']);
  });

  it('gives each redirection once, with its file where every shell agrees on it', () => {
    assert.deepStrictEqual(filesOf('cd src; ls > out 2>> /tmp/log'), ['/work/repo/src/out', '/tmp/log']);
    assert.deepStrictEqual(filesOf('a && cd src; ls > out > /tmp/log'), [UNKNOWN, '/tmp/log']);
    assert.deepStrictEqual(filesOf('ls > "$X"; ls > a*; { ls; } > all'), [UNKNOWN, UNKNOWN, '/work/repo/all']);
    assert.deepStrictEqual(filesOf('for d in a b; do ls > out; cd ..; done'), [UNKNOWN]);
  });

  it('knows no folder from the start where none is given', () => {
    assert.deepStrictEqual(lsFolders('ls; cd src; ls; cd ~; ls; cd /srv; ls', NOWHERE), [UNKNOWN, UNKNOWN, UNKNOWN, '/srv']);
    assert.deepStrictEqual(filesOf('ls > out > /tmp/out', NOWHERE), [UNKNOWN, '/tmp/out']);
  });

  it('tells a script it could read only in part', () => {
    assert.isFalse(certainly("sh -c 'ls'").partial);
    assert.isTrue(certainly('sh -c "ls \'a"').partial);
    assert.isTrue(certainly('ssh host "ls \'a"').partial);
  });

  it('knows no folder after a script of the current shell it could read only in part', () => {
    assert.deepStrictEqual(lsFolders("eval 'cd /srv'; ls"), ['/srv']);
    assert.deepStrictEqual(lsFolders('eval "cd /srv; echo \'a"; ls'), [UNKNOWN]);
  });

  it('gives why the parse of a script of the line stopped', () => {
    const deep = `eval '${pipe('( ', String.repeat(20_000))}ls${pipe(' )', String.repeat(20_000))}'; ls`;

    assert.deepStrictEqual(lsFolders(deep), [UNKNOWN]);
    assert.deepStrictEqual(Array.map(certainly(deep).stops, Struct.get('kind')), ['limit']);
    assert.deepStrictEqual(certainly('ls').stops, []);
  });

  it('ends at the bound of its meter, however deep the loops of a line nest', () => {
    const meter = makeMeter({
      isTimeUp: Function.constFalse,
      work: 1_000_000,
    });

    const loops = Array.reduce(Array.range(1, 40), 'cd ..', (body, level) => {
      return `while a; do V${level}=1; cd a; ${body}; done`;
    });

    certainWalk(
      parse(loops, {
        backticks: 'substitution',
        meter,
      }).script,
      NOWHERE,
      meter,
    );

    assert.isTrue(Option.isSome(limitReached(meter)));
  });

  it('costs about twice as much for twice as many commands', () => {
    assert.isBelow(walkCost(1000) / walkCost(500), 2.5);
  });

  it('reads the separators of the line once for a word, however many variables it has', () => {
    assert.isBelow(splitCost(100) / splitCost(10), 2);
  });

  it('gives the commands of one script the same wrapper, however many words it has', () => {
    const wrappers = Array.flatMap(certainly("env A=1 B=2 sh -c 'a; b'").commands, Struct.get('wrappers'));
    const [first, second] = Array.splitAt(wrappers, 2);

    const areSame = Array.zipWith(first, second, (left, right) => {
      return left === right;
    });

    assert.deepStrictEqual(areSame, [true, true]);
  });

  it(
    'reads arithmetic of any length in one pass',
    () => {
      assert.deepStrictEqual(lsFolders(`((a = 1, $${pipe('x', String.repeat(200_000))})); cd; ls`), ['/home/agent']);
      assert.deepStrictEqual(lsFolders(`((${pipe('x', String.repeat(200_000))} $n = 1)); cd; ls`), [UNKNOWN]);
    },
    PATIENCE,
  );
});

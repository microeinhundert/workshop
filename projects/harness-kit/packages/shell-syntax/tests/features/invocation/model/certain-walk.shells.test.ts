import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Struct } from 'effect';

import { certainly, commandsOf, filesOf, lsFolders, UNKNOWN } from '#tests/helpers/certain-lines.ts';

/**
 * A start in the test folder with the given home folder.
 */
const homeAt = (home: string) => {
  return {
    cwd: Option.some('/work/repo'),
    home: Option.some(home),
  };
};

describe('certainWalk where bash and zsh read a line apart', () => {
  it('knows no value of a parameter zsh reads a modifier or a subscript into', () => {
    assert.deepStrictEqual(commandsOf('B=main; git push origin $B:refs/heads/main'), ['/work/repo$ git push origin <$B:refs/heads/main>']);
    assert.deepStrictEqual(commandsOf(`X=ab; echo "$X[1]" "$X:u" "$X[$X]" $X:gs/a/b/ "a\${X}$X:h"`), [`/work/repo$ echo <$X[1]> <$X:u> <$X[$X]> <$X:gs/a/b/> <a\${X}$X:h>`]);
    assert.deepStrictEqual(commandsOf(`X=ab; echo "$Xé" $X– $é "\${X}–" "$X"–`), ['/work/repo$ echo <$Xé> <$X–> <$é> ab– ab–']);
    assert.deepStrictEqual(lsFolders('D=/srv/app.d; cd $D:r; ls'), [UNKNOWN]);
    assert.deepStrictEqual(filesOf('T=v1; ls > out-$T:latest; ls > "out-$T[1]"'), [UNKNOWN, UNKNOWN]);
  });

  it('knows no value of a parameter zsh reads behind a sign', () => {
    assert.deepStrictEqual(commandsOf('X=ab; echo $=X $~X $^X $+X "$=X" "a$~X" $==X "$~/a"'), ['/work/repo$ echo <$=X> <$~X> <$^X> <$+X> <$=X> <a$~X> <$==X> <$~/a>']);
    assert.deepStrictEqual(commandsOf('echo "$[1+1]" $"a b" "a$" "$%" "$ X"'), ['/work/repo$ echo <$[1+1]> <a b> a$ $% $ X']);
    assert.deepStrictEqual(lsFolders('D=/srv; cd $~D; ls'), [UNKNOWN]);
    assert.deepStrictEqual(filesOf('T=v1; ls > $=T'), [UNKNOWN]);
  });

  it('knows no variable that was assigned a parameter zsh reads its own way', () => {
    assert.deepStrictEqual(commandsOf('X=ab; Y=$X:u; echo "$Y"; Y="$X[1]"; echo "$Y"; Y=$=X; echo "$Y"'), ['/work/repo$ echo <$Y>', '/work/repo$ echo <$Y>', '/work/repo$ echo <$Y>']);
    assert.deepStrictEqual(commandsOf('X=ab; export Y=$X:u; echo "$Y"'), ['/work/repo$ export <Y=$X:u>', '/work/repo$ echo <$Y>']);
    assert.deepStrictEqual(commandsOf('X=ab; echo "X=$X:u"; echo "$X"'), ['/work/repo$ echo <X=$X:u>', '/work/repo$ echo ab']);
    assert.deepStrictEqual(commandsOf(`X=ab; echo \${X::=b}; echo "$X"; Y=; echo \${=Y:=b}; echo "$Y"`), [`/work/repo$ echo <\${X::=b}>`, '/work/repo$ echo <$X>', `/work/repo$ echo <\${=Y:=b}>`, '/work/repo$ echo <$Y>']);
  });

  it('knows no word of a script that such a parameter is written into', () => {
    assert.deepStrictEqual(commandsOf('X=ab; sh -c "echo $X:u $X $=X \\"$X[1]\\""'), ['/work/repo$ [sh] echo <$X:u> ab <$=X> <$X[1]>']);
    assert.deepStrictEqual(commandsOf('X=ab; sh <<E\necho $X:u $X\nE'), ['/work/repo$ [sh] echo <$X:u> ab']);
    assert.deepStrictEqual(commandsOf('X=ab; ssh host "git push origin $X:refs/heads/main"'), ['?$ [ssh] git push origin <$X:refs/heads/main>']);
    assert.deepStrictEqual(commandsOf('X=ab; sh -c $"$X"'), ['/work/repo$ [sh] <$ab>']);
    assert.deepStrictEqual(lsFolders('X=/srv; eval "cd $X:h"; ls'), [UNKNOWN]);
  });

  it('knows no word of a script that holds what the shell around it expands, however the script quotes it', () => {
    assert.deepStrictEqual(commandsOf(`X=ab; sh -c "echo '$X:u' '$X' '$=X' '\\$X'"`), ['/work/repo$ [sh] echo <$X:u> ab <$=X> $X']);
    assert.deepStrictEqual(commandsOf(`sh -c "git commit -m '$MESSAGE' -m \\"$MESSAGE\\""`), ['/work/repo$ [sh] git commit -m <$MESSAGE> -m <$MESSAGE>']);
    assert.deepStrictEqual(commandsOf('sh -c "D=/x; ls $D \\$D"'), ['/work/repo$ [sh] ls <$D> /x']);
    assert.deepStrictEqual(commandsOf(`sh -c "sh -c \\"ls '$F' b\\""`), ['/work/repo$ [sh sh] ls <$F> b']);
    assert.deepStrictEqual(commandsOf(`sh <<E\nls '$F' b\nE`), ['/work/repo$ [sh] ls <$F> b']);
    assert.deepStrictEqual(commandsOf(`sh -c "sudo -u '$U' ls"`), ['/work/repo$ [sh sudo] ls']);
    assert.deepStrictEqual(commandsOf(`sh -c "cd '$F'; ls"`), ['/work/repo$ [sh] cd <$F>', '?$ [sh] ls']);
    assert.deepStrictEqual(commandsOf(`sh -c "D='$F'; export E='$F'; ls \\"\\$D\\" \\"\\$E\\""`), ['/work/repo$ [sh] export <E=$F>', '/work/repo$ [sh] ls <$D> <$E>']);
    assert.deepStrictEqual(filesOf(`sh -c "ls > '$F'"`), [UNKNOWN]);
  });

  it('shows such a word and its wrappers as the line wrote them', () => {
    const { commands, redirections } = certainly(`sh -c "sudo -u '$U' ls '$F' > '$F'"`);

    assert.deepStrictEqual(
      Array.flatMap(commands, ({ words }) => {
        return Array.map(words, Struct.get('text'));
      }),
      ['ls', '$F'],
    );
    assert.deepStrictEqual(
      Array.flatMap(commands, ({ wrappers }) => {
        return Array.map(wrappers, Struct.get('argv'));
      }),
      [
        ['sh', '-c'],
        ['sudo', '-u', '$U'],
      ],
    );
    assert.deepStrictEqual(Array.map(redirections, Struct.get('target')), ['$F']);
  });

  it('knows the value of a parameter where a sign after it, or quotes, keep the two together', () => {
    assert.deepStrictEqual(commandsOf(`B=main; git push origin "$B:main" $B:develop $B:prod \${B}:refs/x "$B":refs/x $B":refs/x" $B\\:r`), ['/work/repo$ git push origin main:main main:develop main:prod main:refs/x main:refs/x main:refs/x main:r']);
    assert.deepStrictEqual(commandsOf(`P=8; A=a; echo $A:80 "$A:$P" $A:/x $A: "\${A}[1]" $A-x $A.x $A/x "\\$=A" '$=A'`), ['/work/repo$ echo a:80 a:8 a:/x a: a[1] a-x a.x a/x $=A $=A']);
  });

  it('stays in its folder where a `cd` goes to an empty home folder', () => {
    assert.deepStrictEqual(lsFolders('HOME=; cd; ls'), ['/work/repo']);
    assert.deepStrictEqual(filesOf('HOME=; cd; ls > f'), ['/work/repo/f']);
    assert.deepStrictEqual(lsFolders('unset HOME; cd; ls'), ['/work/repo']);
    assert.deepStrictEqual(lsFolders('cd; ls', homeAt('')), ['/work/repo']);
    assert.deepStrictEqual(lsFolders('cd /srv; unset HOME; cd; ls; cd -; ls'), ['/srv', UNKNOWN]);
    assert.deepStrictEqual(commandsOf('D=a; unset HOME; cd && D=b; ls "$D"'), ['/work/repo$ unset HOME', '/work/repo$ cd', '/work/repo$ ls <$D>']);
  });

  it('goes to a relative home folder from the folder it is in', () => {
    assert.deepStrictEqual(lsFolders('HOME=rel; cd; ls; cd; ls'), ['/work/repo/rel', '/work/repo/rel/rel']);
    assert.deepStrictEqual(filesOf('HOME=./rel; cd; ls > f'), ['/work/repo/rel/f']);
    assert.deepStrictEqual(lsFolders('cd; ls', homeAt('rel')), ['/work/repo/rel']);
    assert.deepStrictEqual(lsFolders('cd "$D"; HOME=rel; cd; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('HOME=rel; pushd; ls'), [UNKNOWN]);
  });

  it('knows no home folder of a tilde where it is empty or a pattern', () => {
    assert.deepStrictEqual(commandsOf('unset HOME; ls ~ ~/a; D=~/a; ls "$D"; export D=~; ls "$D"'), ['/work/repo$ unset HOME', '/work/repo$ ls <~> <~/a>', '/work/repo$ ls <$D>', '/work/repo$ export <D=~>', '/work/repo$ ls <$D>']);
    assert.deepStrictEqual(commandsOf('HOME=\'/r*\'; ls ~ ~/a; D=~; ls "$D"'), ['/work/repo$ ls <~> <~/a>', '/work/repo$ ls /r*']);
    assert.deepStrictEqual(commandsOf("HOME='/a b'; X=x; ls ~ ~/a ~/$X"), ['/work/repo$ ls /a b /a b/a <~/$X>']);
  });

  it('knows no word whose tilde or equals sign zsh reads behind a value that is empty or ends in a colon', () => {
    assert.deepStrictEqual(commandsOf(`X=; F=a; ls $X~/a "$X"~ ""=ls $X$X~ $F~ $F=ls $X'~' a:~`), [`/work/repo$ ls <$X~/a> <$X~> <=ls> <$X$X~> a~ a=ls ~ a:~`]);
    assert.deepStrictEqual(commandsOf('X=; C=b:; Y=$X~/a; Z=$C~/a; export W=$X=ls; ls "$Y" "$Z" "$W"'), ['/work/repo$ export <W=$X=ls>', '/work/repo$ ls <$Y> <$Z> <$W>']);
  });

  it('knows an unquoted parameter only where no separator of the line may split it', () => {
    assert.deepStrictEqual(commandsOf('IFS=:; X=a:b; ls $X "$X" x$X; ls > $X'), ['/work/repo$ ls <$X> a:b <x$X>', '/work/repo$ ls']);
    assert.deepStrictEqual(filesOf('IFS=:; X=a:b; ls > $X; ls > "$X"'), [UNKNOWN, '/work/repo/a:b']);
    assert.deepStrictEqual(lsFolders('IFS=/; cd $PWD/a; ls'), [UNKNOWN]);
    assert.deepStrictEqual(commandsOf('X=a:b; read -r IFS; ls $X "$X"'), ['/work/repo$ read -r IFS', '/work/repo$ ls <$X> a:b']);
    assert.deepStrictEqual(commandsOf('X=a:b; test -f x && IFS=:; ls $X'), ['/work/repo$ test -f x', '/work/repo$ ls <$X>']);
    assert.deepStrictEqual(commandsOf('unset IFS; X="a b"; Y=a:b; ls $X $Y'), ['/work/repo$ unset IFS', '/work/repo$ ls <$X> a:b']);
    assert.deepStrictEqual(commandsOf('IFS=,; X=a:b; Y=$X; export Z=$X; ls $X "$Y" "$Z"'), ['/work/repo$ export Z=a:b', '/work/repo$ ls a:b a:b a:b']);
  });

  it('knows no word of an unquoted parameter whose other text holds a separator, at which bash splits it too', () => {
    assert.deepStrictEqual(commandsOf('IFS=:; X=ab; ls $X:main a:$X "$X":main $X":main" $X\\:main a:b'), ['/work/repo$ ls <$X:main> <a:$X> ab:main ab:main ab:main a:b']);
    assert.deepStrictEqual(commandsOf('IFS=/; X=x; ls ~/$X ~/a'), ['/work/repo$ ls <~/$X> /home/agent/a']);
    assert.deepStrictEqual(filesOf('IFS=-; X=x; ls > out-$X; ls > out-"$X"'), [UNKNOWN, '/work/repo/out-x']);
    assert.deepStrictEqual(commandsOf('IFS=:; X=ab; eval ls $X:main "$X:main"'), ['/work/repo$ [eval] ls <ab:main> ab:main']);
    assert.deepStrictEqual(commandsOf('IFS=:; X=cd; eval $X:/srv "; ls"'), ['/work/repo$ [eval] <cd:/srv>', '?$ [eval] ls']);
    assert.deepStrictEqual(commandsOf('IFS=:; X=ab; Y=$X:main; export Z=$X:main; ls "$Y" "$Z"'), ['/work/repo$ export <Z=$X:main>', '/work/repo$ ls ab:main ab:main']);
    assert.deepStrictEqual(lsFolders('IFS=M; X=x; export HOME=$X; cd; ls'), [UNKNOWN]);
    assert.deepStrictEqual(commandsOf('IFS=/; X=x; eval "ls ~/$X"; eval ls ~/$X'), ['/work/repo$ [eval] ls /home/agent/x', '/work/repo$ [eval] ls <~/x>']);
    assert.deepStrictEqual(commandsOf('IFS=h; X=x; eval ls ~/$X'), ['/work/repo$ [eval] ls <~/x>']);
  });

  it('knows no unquoted parameter after what may have set the separators out of sight', () => {
    assert.deepStrictEqual(commandsOf('. ./set.sh; X=a:b; ls $X "$X"'), ['/work/repo$ . ./set.sh', '?$ ls <$X> a:b']);
    assert.deepStrictEqual(commandsOf('go() { IFS=:; }; go; X=a:b; ls $X'), ['/work/repo$ go', '?$ ls <$X>']);
    assert.deepStrictEqual(commandsOf('X=a1b; ((IFS = 1)); ls $X'), ['/work/repo$ ls <$X>']);
    assert.deepStrictEqual(commandsOf('export "$1=:"; X=a:b; ls $X'), ['/work/repo$ export <$1=:>', '/work/repo$ ls <$X>']);
    assert.deepStrictEqual(commandsOf('IFS=:; X=a:b; eval ls $X; ssh host ls $X'), ['/work/repo$ [eval] ls <$X>', '?$ [ssh] ls <$X>']);
  });

  it('knows an unquoted parameter past separators set for another command or shell', () => {
    assert.deepStrictEqual(commandsOf('X=a:b; IFS=: read -r a b; ls $X'), ['/work/repo$ read -r a b', '/work/repo$ ls a:b']);
    assert.deepStrictEqual(commandsOf("IFS=:; sh -c 'X=a:b; ls $X'"), ['/work/repo$ [sh] ls a:b']);
    assert.deepStrictEqual(commandsOf('n=1; ((n = n + 1)); X=a:b; ls $X ~'), ['/work/repo$ ls a:b /home/agent']);
  });

  it('knows no home folder after what may have set it out of sight', () => {
    assert.deepStrictEqual(lsFolders('((HOME = 2)); cd; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('echo $((HOME = 2)); cd; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('for ((HOME = 2; HOME < 3; HOME++)); do cd; ls; done'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('N=HOME; (($N = 2)); cd; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('(( $(cat f) = 2 )); cd; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders(`(( \${N:-HOM}E = 2 )); cd; ls`), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('(( i = $n, $N[0] = 2 )); cd; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('((i = ++$N)); cd; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('((++HO$N)); cd; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('eval "((++$N))"; cd; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('((i = $i + 1, i <<= $n, i++)); cd; ls'), ['/home/agent']);
    assert.deepStrictEqual(lsFolders('for ((i = $n; i <= $N; i += 2)); do cd; ls; done'), ['/home/agent']);
    assert.deepStrictEqual(lsFolders('read -r "$1"; cd; ls'), [UNKNOWN]);
    assert.deepStrictEqual(lsFolders('export "$1=/x"; cd; ls; unset HOME; printf -v "$1" a; cd; ls'), [UNKNOWN, UNKNOWN]);
    assert.deepStrictEqual(lsFolders('export X="$1"; printf "$1"; cd; ls'), ['/home/agent']);
  });
});

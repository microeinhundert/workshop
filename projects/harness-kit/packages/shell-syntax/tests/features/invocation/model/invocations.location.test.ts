import { assert, describe, it } from '@effect/vitest';
import { Array, Struct } from 'effect';

import { standardCommands } from '#src/features/invocation/model/command-rendering.ts';
import { invocations } from '#src/features/invocation/model/invocations.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { summarize, TEST_LOCATION } from '#tests/helpers/invocation-summary.ts';

/**
 * The folder of every command a text runs, by its command line.
 */
const foldersOf = (source: string) => {
  return Array.map(summarize(source), ({ command, cwd }) => {
    return `${command} @ ${cwd}`;
  });
};

/**
 * The environment the first command of a text runs with.
 */
const environmentOf = (source: string) => {
  return Array.flatMap(invocations(parse(source).script, TEST_LOCATION), ({ command }) => {
    return Array.map(standardCommands(command), Struct.get('options'));
  });
};

describe('invocations: the folder and environment of each command (lib.sh command_location)', () => {
  it('starts in the given folder', () => {
    assert.deepStrictEqual(foldersOf('git status'), ['git status @ /work/repo']);
  });

  it.each([
    {
      expected: ['cd sub @ /work/repo', 'git push @ /work/repo/sub'],
      source: 'cd sub && git push',
    },
    {
      expected: ['cd /tmp/x @ /work/repo', 'git push @ /tmp/x'],
      source: 'cd /tmp/x; git push',
    },
    {
      expected: ['cd a/b @ /work/repo', 'cd ../c @ /work/repo/a/b', 'git push @ /work/repo/a/c'],
      source: 'cd a/b && cd ../c && git push',
    },
    {
      expected: ['pushd /srv @ /work/repo', 'git push @ /srv', 'popd @ /srv', 'ls @ /work/repo'],
      source: 'pushd /srv; git push; popd; ls',
    },
    {
      expected: ['cd x @ /work/repo', 'exit 1 @ /work/repo/x', 'git push @ /work/repo/x'],
      source: 'cd x || exit 1; git push',
    },
    {
      expected: ['cd @ /work/repo', 'git push @ /home/agent'],
      source: 'cd; git push',
    },
    {
      expected: ['cd /a @ /work/repo', 'cd - @ /a', 'git push @ /work/repo'],
      source: 'cd /a; cd -; git push',
    },
  ])('follows cd and pushd hops through the chain: $source', ({ expected, source }) => {
    assert.deepStrictEqual(foldersOf(source), expected);
  });

  it('leaves the folder of a subshell group behind it', () => {
    assert.deepStrictEqual(foldersOf('(cd /tmp && ls); git push'), ['cd /tmp @ /work/repo', 'ls @ /tmp', 'git push @ /work/repo']);
  });

  it('drops a cd that sits before a pipe, which runs in a subshell', () => {
    assert.deepStrictEqual(foldersOf('cd /tmp | cat; git push'), ['cd /tmp | cat @ /work/repo', 'git push @ /work/repo']);
  });

  it('drops a cd sent to the background', () => {
    assert.deepStrictEqual(foldersOf('cd /tmp & git push'), ['cd /tmp @ /work/repo', 'git push @ /work/repo']);
  });

  it.each([
    {
      expected: '/home/agent/src',
      source: 'cd ~/src; git push',
    },
    {
      expected: '/home/agent/src',
      source: 'cd $HOME/src; git push',
    },
    {
      expected: '/home/agent/src',
      source: `cd "\${HOME}/src"; git push`,
    },
    {
      expected: '/work/repo/sub',
      source: 'cd $PWD/sub; git push',
    },
    {
      expected: '/work/repo/sub',
      source: `cd \${PWD}/sub; git push`,
    },
    {
      expected: '/work/repo/pkg',
      source: 'cd "$CLAUDE_PROJECT_DIR/pkg"; git push',
    },
    {
      expected: '/opt/app',
      source: 'DIR=/opt/app; cd $DIR; git push',
    },
  ])('expands ~, $HOME, $PWD and the variables it knows: $source', ({ expected, source }) => {
    assert.include(foldersOf(source), `git push @ ${expected}`);
  });

  it('reads a home folder the line sets as any path of a cd: an empty one leaves the folder, a relative one is below it', () => {
    assert.include(foldersOf('HOME=; cd; git push'), 'git push @ /work/repo');
    assert.include(foldersOf('HOME=sub; cd; git push'), 'git push @ /work/repo/sub');
    assert.include(foldersOf('cd $SOMEWHERE; HOME=sub; cd; git push'), 'git push @ ?');
  });

  it.each([
    {
      source: 'cd "$(git rev-parse --show-toplevel)"; git push',
    },
    {
      source: 'cd `pwd`/x; git push',
    },
    {
      source: 'cd $SOMEWHERE; git push',
    },
    {
      source: 'DIR=$(mktemp -d); cd $DIR; git push',
    },
  ])('loses the folder after a cd to a substitution or an unknown variable: $source', ({ source }) => {
    assert.include(foldersOf(source), 'git push @ ?');
  });

  it('walks the substitutions of an element assignment, loses the variable it sets and keeps it out of the environment', () => {
    assert.deepStrictEqual(foldersOf('a[$(git push)]=1; m["$(git fetch)"]+=x; b[0]=$(git status)'), ['git push @ /work/repo', 'git fetch @ /work/repo', 'git status @ /work/repo']);
    assert.include(foldersOf('DIR=/opt/app; DIR[1]=/x; cd $DIR; git push'), 'git push @ ?');
    assert.deepStrictEqual(environmentOf('a[0]=x GIT_DIR=/x/.git git status'), [
      {
        cwd: '/work/repo',
        env: {
          GIT_DIR: '/x/.git',
        },
        extendEnv: true,
      },
    ]);
  });

  it('reads a quoted "; cd x" as text, not as a hop, unlike the reference', () => {
    assert.deepStrictEqual(foldersOf('echo "done; cd /tmp"; git push'), ["echo 'done; cd /tmp' @ /work/repo", 'git push @ /work/repo']);
  });

  it('gives a command the environment of its NAME=value prefixes, on top of the inherited one', () => {
    assert.deepStrictEqual(environmentOf('GIT_DIR=/x/.git GIT_WORK_TREE=/x git status'), [
      {
        cwd: '/work/repo',
        env: {
          GIT_DIR: '/x/.git',
          GIT_WORK_TREE: '/x',
        },
        extendEnv: true,
      },
    ]);
  });

  it('gives env -i a fresh environment and env -C its folder', () => {
    assert.deepStrictEqual(environmentOf('env -i -C sub MODE=fast make'), [
      {
        cwd: '/work/repo/sub',
        env: {
          MODE: 'fast',
        },
        extendEnv: false,
      },
    ]);
  });

  it('moves to the folder of env -C and sudo -D only, not of another wrapper’s -C or -D', () => {
    assert.deepStrictEqual(Array.flatMap(['env --chdir sub make', 'sudo -D sub make', 'sudo -C 3 make', 'doas -C doas.conf make', 'chrt -D 300 0 make'], foldersOf), [
      'make @ /work/repo/sub',
      'make @ /work/repo/sub',
      'make @ /work/repo',
      'make @ /work/repo',
      'make @ /work/repo',
    ]);
  });

  it('runs the command of parallel -S or --sshlogin on a remote host, in no local folder', () => {
    assert.deepStrictEqual(Array.flatMap(["parallel -S host 'rm x' ::: a", 'parallel --sshlogin host rm x ::: a', 'parallel -Shost rm x ::: a'], foldersOf), ['rm x @ ?', 'rm x @ ?', 'rm x @ ?']);
  });

  it('runs a command on a remote host in no local folder', () => {
    assert.deepStrictEqual(foldersOf('ssh deploy@host "cd /srv && rm -rf cache"'), ['cd /srv @ ?', 'rm -rf cache @ ?']);
  });

  it('marks every command of a script on a remote host remote, a pipe included, unlike a local one whose folder is lost', () => {
    const source = "ssh host 'touch a'; parallel -S host 'rm x' ::: a; ssh host 'a | b'; cd \"$(pwd)\" && touch c; touch d | ssh host e";

    const remote = Array.zipWith(summarize(source), invocations(parse(source).script, TEST_LOCATION), ({ command }, invocation) => {
      return `${command}: remote ${invocation.remote}`;
    });

    assert.deepStrictEqual(remote, ['touch a: remote true', 'rm x: remote true', 'a | b: remote true', 'pwd: remote false', "cd '$(pwd)': remote false", 'touch c: remote false', 'e: remote true', 'touch d: remote false']);
  });
});

import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option } from 'effect';

import { gitCommands, resolvedPath } from '#src/shared/model/git-commands.ts';

/**
 * Where the commands of these tests start.
 */
const START = {
  cwd: '/work/repository',
  environment: {
    HOME: '/home/agent',
  },
};

/**
 * The subcommands and arguments of the git commands of a line.
 */
const subcommandsOf = (line: string) => {
  return Array.map(gitCommands(line, START), ({ invocation }) => {
    return Array.prepend(invocation.args, Option.getOrElse(invocation.subcommand, Function.constant('')));
  });
};

/**
 * The folders the git commands of a line run in; `?` for one that cannot be placed.
 */
const foldersOf = (line: string) => {
  return Array.map(gitCommands(line, START), ({ location }) => {
    return Option.match(location, {
      onNone: Function.constant('?'),
      onSome: ({ folder }) => {
        return folder;
      },
    });
  });
};

describe('gitCommands', () => {
  it('matches git behind -C, -c with a quoted value and --git-dir, and nothing else', () => {
    assert.deepStrictEqual(subcommandsOf('git -C path push; git -c "user.name=A B" push; git --git-dir=.git push; gitx push; echo git push'), [['push'], ['push'], ['push']]);
  });

  it('reads another subcommand, and the bare word, as no push', () => {
    assert.deepStrictEqual(subcommandsOf('git pushx origin; git'), [['pushx', 'origin'], ['']]);
  });

  it('reads the arguments of the invocation itself, not those of an earlier one', () => {
    assert.deepStrictEqual(subcommandsOf('echo push develop && git push origin feature/x'), [['push', 'origin', 'feature/x']]);
  });

  it('ends the arguments at the next command and at the newline', () => {
    assert.deepStrictEqual(subcommandsOf('git push origin a; git status\ngit fetch origin develop'), [['push', 'origin', 'a'], ['status'], ['fetch', 'origin', 'develop']]);
  });

  it('gives no arguments to an invocation that ends at a separator', () => {
    assert.deepStrictEqual(subcommandsOf('git push;git push&&git status'), [['push'], ['push'], ['status']]);
  });

  it('places each command through cd, -C, ~ and an absolute git dir, and leaves one after an unknown cd unplaced', () => {
    assert.deepStrictEqual(foldersOf('git -C ./x status; cd ../sibling && git -C x status; cd ~/r && git status; cd "$X" && git status; cd "$X" && git --git-dir=/tmp/x/.git status'), [
      '/work/repository/x',
      '/work/sibling/x',
      '/home/agent/r',
      '?',
      '/tmp/x/.git',
    ]);
  });

  it('reads -C through the variables the line sets and a leading ~, and places no command whose -C it cannot know', () => {
    assert.deepStrictEqual(foldersOf('D=/srv/app; git -C "$D" status; git -C ~/r status; git -C "$UNSET" status; git -C "$(pick)" status; cd "$X" && git -C "$X/sub" status'), ['/srv/app', '/home/agent/r', '?', '?', '?']);
  });

  it('points a command at no git dir or work tree it cannot know, and at one a variable the line sets names', () => {
    const [unknown, known] = gitCommands('git --git-dir "$G" --work-tree="$T" status; G=/g/.git; git --git-dir "$G" status', START);

    assert.deepStrictEqual(
      [unknown?.location, known?.location],
      [
        Option.some({
          folder: '/work/repository',
          gitDir: Option.none(),
          workTree: Option.none(),
        }),
        Option.some({
          folder: '/work/repository',
          gitDir: Option.some('/g/.git'),
          workTree: Option.none(),
        }),
      ],
    );
  });

  it('points a command at the git dir and work tree of its options or its variables', () => {
    const [byOptions, byVariables] = gitCommands('git --git-dir .git --work-tree=../tree status; GIT_DIR=/tmp/x/.git GIT_WORK_TREE=/tmp/x git status', START);

    assert.deepStrictEqual(
      [byOptions?.location, byVariables?.location],
      [
        Option.some({
          folder: '/work/repository',
          gitDir: Option.some('/work/repository/.git'),
          workTree: Option.some('/work/tree'),
        }),
        Option.some({
          folder: '/work/repository',
          gitDir: Option.some('/tmp/x/.git'),
          workTree: Option.some('/tmp/x'),
        }),
      ],
    );
  });

  it('resolves paths against a folder, collapsing ., .. and repeated slashes', () => {
    assert.deepStrictEqual([resolvedPath('/a/b', '../c/d'), resolvedPath('/a', '/x/../y'), resolvedPath('/', '..')], ['/a/c/d', '/y', '/']);
  });
});

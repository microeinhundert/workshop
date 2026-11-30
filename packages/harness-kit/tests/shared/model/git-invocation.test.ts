import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { gitInvocation } from '#src/shared/model/git-invocation.ts';

describe('gitInvocation', () => {
  it('reads the subcommand past -C, -c with a quoted value, --git-dir, --work-tree and --no-pager, keeping each option with its value', () => {
    const invocation = gitInvocation(['-C', 'path', '-c', 'user.name=A B', '--git-dir=.git', '--work-tree', 'tree', '--no-pager', 'push', 'origin', 'main']);

    assert.deepStrictEqual(invocation, {
      args: ['origin', 'main'],
      configs: ['user.name=A B'],
      options: [
        {
          name: '-C',
          value: Option.some('path'),
        },
        {
          name: '-c',
          value: Option.some('user.name=A B'),
        },
        {
          name: '--git-dir',
          value: Option.some('.git'),
        },
        {
          name: '--work-tree',
          value: Option.some('tree'),
        },
        {
          name: '--no-pager',
          value: Option.none(),
        },
      ],
      subcommand: Option.some('push'),
    });
  });

  it('reads settings given in one word, -c<setting> and --config-env=<setting>', () => {
    const invocation = gitInvocation(['-ccore.hooksPath=x', '--config-env=core.editor=EDITOR', 'commit']);

    assert.deepStrictEqual([invocation.configs, invocation.subcommand], [['core.hooksPath=x', 'core.editor=EDITOR'], Option.some('commit')]);
  });

  it('reads no subcommand from git alone or from options alone, and another subcommand as itself', () => {
    assert.deepStrictEqual([gitInvocation([]).subcommand, gitInvocation(['--no-pager']).subcommand, gitInvocation(['pushx', 'origin']).subcommand], [Option.none(), Option.none(), Option.some('pushx')]);
  });
});

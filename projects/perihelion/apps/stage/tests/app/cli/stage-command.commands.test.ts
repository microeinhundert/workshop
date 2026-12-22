import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { stageCommand } from '#src/app/cli/stage-command.ts';

describe('Stage command', () => {
  it('offers the engine’s tasks, the stage’s own comparisons and profiles, and the care of its source', () => {
    const names = Array.flatMap(stageCommand.subcommands, ({ commands }) => {
      return Array.map(commands, ({ name }) => {
        return name;
      });
    });

    assert.deepStrictEqual(names, ['build', 'generate', 'test', 'editor', 'mcp', 'game', 'capture', 'bench', 'compare', 'profile', 'format', 'comments', 'lint']);
  });
});

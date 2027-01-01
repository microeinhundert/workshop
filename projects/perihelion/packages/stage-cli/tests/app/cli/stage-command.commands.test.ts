import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';
import type { Command } from 'effect/cli';

import { compareCommand } from '#src/app/cli/compare-command.ts';
import { profileCommand } from '#src/app/cli/profile-command.ts';
import { stageCommand } from '#src/app/cli/stage-command.ts';
import { syncCommand } from '#src/app/cli/sync-command.ts';

/**
 * The names of a command's subcommands, in the order its help lists them.
 */
const subcommandNames = ({ subcommands }: Command.Command.Any) => {
  return Array.flatMap(subcommands, ({ commands }) => {
    return Array.map(commands, ({ name }) => {
      return name;
    });
  });
};

describe('Stage command subcommands', () => {
  it('offers Sentry’s plugin, the engine’s tasks, the stage’s own comparisons and profiles, and the care of its source', () => {
    assert.deepStrictEqual(subcommandNames(stageCommand), ['sentry', 'build', 'global-shaders', 'generate', 'test', 'editor', 'mcp', 'examples', 'game', 'capture', 'bench', 'compare', 'film', 'sync', 'profile', 'format', 'comments', 'shaders', 'lint']);
  });

  it('compare measures two images, the lights’ reaches, a sequence of frames and the heads’ shafts', () => {
    assert.deepStrictEqual(subcommandNames(compareCommand), ['images', 'reaches', 'sequence', 'shafts']);
  });

  it('sync writes the Track to record over, records the stage, measures a recording and reads the log of the pictures', () => {
    assert.deepStrictEqual(subcommandNames(syncCommand), ['track', 'record', 'measure', 'pictures']);
  });

  it('profile reads the GPU’s profile', () => {
    assert.deepStrictEqual(subcommandNames(profileCommand), ['gpu']);
  });
});

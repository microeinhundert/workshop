import { Command } from 'effect/cli';

import { buildCommand } from '#src/app/cli/build-command.ts';
import { reviewCommand } from '#src/app/cli/review-command.ts';

/**
 * `house-storybook`: builds the Storybook of the repository, and shows what a branch changes in it.
 */
export const houseStorybookCommand = Command.make('house-storybook').pipe(Command.withDescription('The one Storybook of the repository'), Command.withSubcommands([buildCommand, reviewCommand]));

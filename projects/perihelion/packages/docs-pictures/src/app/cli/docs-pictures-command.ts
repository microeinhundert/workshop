import { Command } from 'effect/cli';

import { dueCommand } from '#src/app/cli/due-command.ts';
import { takeCommand } from '#src/app/cli/take-command.ts';

/**
 * `docs-pictures`: takes the pictures of the stage the docs show.
 */
export const docsPicturesCommand = Command.make('docs-pictures').pipe(Command.withDescription('Take the pictures of the stage the docs show, each by its recipe'), Command.withSubcommands([takeCommand, dueCommand]));

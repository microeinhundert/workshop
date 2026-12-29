import { Command } from 'effect/cli';

import { lintFixCommand } from './lint-fix-command.ts';
import { lintRuleCommand } from './lint-rule-command.ts';
import { newRuleCommand } from './new-rule-command.ts';

/**
 * The command line for work on the house rules, one subcommand per task;
 * a subcommand lives in its own `src/app/cli/<name>-command.ts`.
 */
export const houseRulesCommand = Command.make('house-rules').pipe(Command.withDescription('Scaffold a house rule, list what rules report and apply their fixes'), Command.withSubcommands([lintFixCommand, lintRuleCommand, newRuleCommand]));

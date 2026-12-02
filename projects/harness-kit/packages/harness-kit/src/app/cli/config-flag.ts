import { Flag, GlobalFlag } from 'effect/cli';

/**
 * `--config <path>`: the harness configuration every subcommand uses, instead of `harness.config.ts` or
 * `harness.config.json` at the repository root. A plugin's hooks pass `${CLAUDE_PLUGIN_ROOT}/harness.config.ts`.
 */
export const ConfigFlag = GlobalFlag.Setting('config')({
  flag: Flag.String('config').pipe(Flag.optional, Flag.withDescription('The harness configuration to use instead of harness.config.ts or harness.config.json at the repository root')),
});

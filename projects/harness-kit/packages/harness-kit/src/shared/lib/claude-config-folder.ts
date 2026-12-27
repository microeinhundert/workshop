import { Effect, Option, Path } from 'effect';

import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * The Claude Code configuration folder (`CLAUDE_CONFIG_DIR`, else `~/.claude`), none when neither is known.
 */
export const claudeConfigFolder = Effect.fnUntraced(function* () {
  const path = yield* Path.Path;
  const configured = yield* sessionVariable('CLAUDE_CONFIG_DIR');
  const home = yield* sessionVariable('HOME');

  return Option.orElse(configured, () => {
    return Option.map(home, (found) => {
      return path.join(found, '.claude');
    });
  });
});

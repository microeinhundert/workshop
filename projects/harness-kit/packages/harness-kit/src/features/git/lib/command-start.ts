import type { Location } from '@microeinhundert/harness-kit-shell-syntax';
import { Effect, Function, Option } from 'effect';

import { sessionVariable } from '#src/shared/lib/session-variable.ts';
import { resolvedPath } from '#src/shared/model/resolved-path.ts';

/**
 * Where a screened command line starts: the payload's `cwd`, with the hook's `$HOME` for `~` and `$HOME/…`.
 */
export const commandStart = Effect.fn('commandStart')(function* (cwd: string) {
  const home = yield* sessionVariable('HOME');

  const start: Location = {
    cwd: resolvedPath('/', cwd),
    environment: Option.match(home, {
      onNone: Function.constant({}),
      onSome: (value) => {
        return {
          HOME: value,
        };
      },
    }),
  };

  return start;
});

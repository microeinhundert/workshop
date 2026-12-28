import { unindent } from '@microeinhundert/effect-kit';
import { Effect, Path } from 'effect';

import { untilWritten } from '#src/shared/lib/start-signal.ts';

/**
 * The file a {@link HANGING_MODULE} writes beside itself as it starts.
 */
const STARTED = 'module-started';

/**
 * The text of a module, such as a configuration, whose import never ends: it notes beside itself that it runs, which
 * {@link moduleStarted} waits for, and then waits for good.
 */
export const HANGING_MODULE = unindent`
  import { writeFileSync } from 'node:fs';

  writeFileSync(new URL('${STARTED}', import.meta.url), '');

  await new Promise(() => {});

  export default {};
`;

/**
 * Waits until the {@link HANGING_MODULE} in a folder runs.
 */
export const moduleStarted = Effect.fnUntraced(function* (folder: string) {
  const path = yield* Path.Path;

  yield* untilWritten(path.join(folder, STARTED));
});

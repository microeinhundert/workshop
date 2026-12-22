import { pipe, Schema, String } from 'effect';

import { unexpressedCheck } from '#src/shared/model/json-schema-check.ts';
import { isPrintableName, shownName } from '#src/shared/model/printed-text.ts';

/**
 * A remote as a configuration names it: a name, a path or a URL `git push` takes. Refused when decoding if it starts
 * with a dash, which git reads as an option whatever quotes it (`git push --mirror` deletes what the remote has and
 * the checkout lacks), or if a character of it cannot be printed in the commands the kit gives.
 */
export const RemoteNameSchema = Schema.NonEmptyString.check(
  Schema.makeFilter(
    (remote) => {
      if (pipe(remote, String.startsWith('-'))) {
        return `is not a remote, since git reads the leading dash as an option: ${shownName(remote)}`;
      }

      return isPrintableName(remote) || `is not a remote, since it holds characters that cannot be printed: ${shownName(remote)}`;
    },
    {
      toJsonSchema: unexpressedCheck,
    },
  ),
);

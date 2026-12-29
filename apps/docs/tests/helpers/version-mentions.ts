import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect, Option } from 'effect';

import { coveredRelease } from '#src/app/vite/covered-release.ts';
import type { DocsProfile } from '#src/shared/model/contribution.ts';
import { problemsInTextFiles } from '#tests/helpers/text-files.ts';
import { versionMentions } from '#tests/helpers/version-mention-text.ts';

/**
 * Every version of the documented package that the text files below the given folders name and the docs do not
 * describe, one problem for each, with its file: an install command, a command run with `npx` or a dependency that
 * would get another version than the one the docs cover. The covered release is the one the build reads for the
 * profile, in the repository `from` lies in (this module's by default), so the docs of every release are held to the
 * version they ship with; a profile that names no package finds none.
 */
export const versionMentionsIn = Effect.fn('versionMentionsIn')(function* (profile: DocsProfile, folders: readonly string[], from: string = import.meta.dirname) {
  const root = yield* workspaceRoot(from);
  const covered = yield* coveredRelease(root, profile);

  if (Option.isNone(covered)) {
    return [];
  }

  return yield* problemsInTextFiles(folders, (text) => {
    return versionMentions(text, covered.value);
  });
});

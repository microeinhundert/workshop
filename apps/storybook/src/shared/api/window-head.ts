import { repositoryAt } from '@microeinhundert/workspaces';
import { Effect } from 'effect';

import { frameHead } from '#src/shared/model/look-head.ts';

/**
 * What the head of the window round the stories gets, which names the repository a folder is in.
 */
export const windowHead = Effect.fn('windowHead')(function* (folder: string, isInSite: boolean) {
  const { manifest } = yield* repositoryAt(folder);

  return frameHead({
    isInSite,
    repository: `${manifest.name}`,
  });
});

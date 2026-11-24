import { Effect } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import type { LinkedView } from '#src/app/views/linked-views.ts';
import { viewerLinks } from '#src/app/views/viewer.ts';

/**
 * Answers a Studio query or command for the viewer: its use case runs on the viewer's Studio and its result is
 * presented on the viewer's origin. The program runs within `asViewer`, which opens the viewer's repositories.
 */
export const view = Effect.fnUntraced(function* <Input, Value, View>(linked: LinkedView<Input, Value, View>, input: Input) {
  const links = yield* viewerLinks;
  const studio = yield* StudioService;
  const value = yield* linked.run(studio, input);

  return yield* linked.present(value, links);
});

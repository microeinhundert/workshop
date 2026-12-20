import { Effect, FileSystem, Path } from 'effect';

import { ReferenceBrowser } from '#src/features/reference/api/reference-browser.ts';
import { requirePatchedPage } from '#src/features/reference/lib/page-patch.ts';
import type { ReferenceSession } from '#src/features/reference/model/reference-browser-port.ts';
import { referenceLayout, type ReferenceLayout } from '#src/features/reference/model/reference-layout.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * A copy of the vendored page with the hook appended to its module script, in a temporary folder that lasts as long as
 * the scope: its `file:` URL. The vendored page is only read, so it stays as its author published it. Fails with
 * `ModuleScriptMissing` where the page has no module script.
 */
const patchedReferencePage = Effect.fn('patchedReferencePage')(function* (layout: ReferenceLayout) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const page = yield* fileSystem.readFileString(layout.page);
  const hook = yield* fileSystem.readFileString(layout.hook);
  const patched = yield* Effect.fromResult(requirePatchedPage(page, hook));
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const file = path.join(folder, path.basename(layout.page));

  yield* fileSystem.writeFileString(file, patched);

  const url = yield* path.toFileUrl(file);

  return url.href;
});

/**
 * The patched copy of the stage project's vendored page, open in the reference browser for the scope as the session
 * asks: the page, and the reference layout of the project.
 */
export const openedReferencePage = Effect.fn('openedReferencePage')(function* (session: Omit<ReferenceSession, 'url'>) {
  const path = yield* Path.Path;
  const stageProject = yield* StageProject;
  const referenceBrowser = yield* ReferenceBrowser;
  const layout = referenceLayout(path, stageProject.root);
  const url = yield* patchedReferencePage(layout);

  const page = yield* referenceBrowser.open({
    ...session,
    url,
  });

  return {
    layout,
    page,
  };
});

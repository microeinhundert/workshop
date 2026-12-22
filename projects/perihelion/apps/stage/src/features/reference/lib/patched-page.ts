import { Effect, FileSystem, Path } from 'effect';

import { ReferenceBrowser } from '#src/features/reference/api/reference-browser.ts';
import { requirePatchedPage } from '#src/features/reference/lib/page-patch.ts';
import { unusableFiles } from '#src/features/reference/lib/unusable-files.ts';
import type { ReferenceSession } from '#src/features/reference/model/reference-browser-port.ts';
import { referenceLayout, type ReferenceLayout } from '#src/features/reference/model/reference-layout.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * The failure of the page's copy that could not be made, naming the file and why.
 */
const uncopied = unusableFiles('The reference page could not be copied with its hook');

/**
 * Writes a page into a temporary folder that lasts as long as the scope: its `file:` URL.
 */
const writtenPage = Effect.fnUntraced(function* (name: string, page: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const file = path.join(folder, name);

  yield* fileSystem.writeFileString(file, page);

  const url = yield* path.toFileUrl(file);

  return url.href;
});

/**
 * A copy of the vendored page with the hook appended to its module script, in a temporary folder that lasts as long as
 * the scope: its `file:` URL. The vendored page is only read, so it stays as its author published it. Fails with
 * `ModuleScriptMissing` where the page has no module script, and with `ReferenceFilesUnusable` where the page or the
 * hook cannot be read or the copy not be written.
 */
const patchedReferencePage = Effect.fn('patchedReferencePage')(function* (layout: ReferenceLayout) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const page = yield* Effect.mapError(fileSystem.readFileString(layout.page), uncopied);
  const hook = yield* Effect.mapError(fileSystem.readFileString(layout.hook), uncopied);
  const patched = yield* Effect.fromResult(requirePatchedPage(page, hook));

  return yield* Effect.mapError(writtenPage(path.basename(layout.page), patched), uncopied);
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

import { Effect } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { ComposeAttachSnapshot, SnapshotInspect, SnapshotPreview, SnapshotSaved, SnapshotSearch } from '#src/app/mcp/snapshot-tool-definitions.ts';
import { plainView } from '#src/app/views/linked-view.ts';
import { searchStartOf } from '#src/features/snapshots/model/snapshot-find-request.ts';
import { foundPage } from '#src/features/snapshots/model/snapshot-found-page.ts';

/**
 * Searches the providers under the person's saved search defaults, narrowed by what the call names: the saved licence
 * mode always applies, since no input names one.
 */
const findSnapshots = Effect.fnUntraced(function* (studio: Studio, request: typeof SnapshotSearch.parametersSchema.Type) {
  const preferences = yield* studio.readSnapshotPreferences();
  const page = yield* studio.searchSnapshots(searchStartOf(preferences, request));

  return foundPage(page, preferences.licenceMode);
});

/**
 * The summaries of what the person saved, under their saved licence mode: only the newest favorites, collections and
 * collection members are read.
 */
const savedSnapshotsOf = Effect.fnUntraced(function* (studio: Studio) {
  const { licenceMode } = yield* studio.readSnapshotPreferences();

  return yield* studio.readSavedSnapshots(licenceMode);
});

/**
 * Previews the snapshots the call names under the person's saved licence mode.
 */
const inspectSnapshots = Effect.fnUntraced(function* (studio: Studio, input: typeof SnapshotInspect.parametersSchema.Type) {
  const { licenceMode } = yield* studio.readSnapshotPreferences();

  return yield* studio.inspectSnapshots({
    ...input,
    licenceMode,
  });
});

/**
 * Shows the snapshots the call names as a card under the person's saved licence mode.
 */
const showSnapshots = Effect.fnUntraced(function* (studio: Studio, input: typeof SnapshotPreview.parametersSchema.Type) {
  const { licenceMode } = yield* studio.readSnapshotPreferences();

  return yield* studio.showSnapshots({
    ...input,
    licenceMode,
  });
});

/**
 * Attaches the snapshot as the draft's scene under the person's saved licence mode.
 */
const attachSnapshot = Effect.fnUntraced(function* (studio: Studio, input: typeof ComposeAttachSnapshot.parametersSchema.Type) {
  const { licenceMode } = yield* studio.readSnapshotPreferences();

  return yield* studio.attachSnapshotScene({
    ...input,
    licenceMode,
  });
});

/**
 * The Snapshot Finder's tools an inbound adapter answers, with the view each answers with. Each reads the person's
 * saved search defaults and runs under their licence mode; no input carries one.
 */
export const SNAPSHOT_TOOL_VIEWS = {
  attachSnapshot: plainView({
    input: ComposeAttachSnapshot.parametersSchema,
    run: attachSnapshot,
  }),
  findSnapshots: plainView({
    input: SnapshotSearch.parametersSchema,
    run: findSnapshots,
  }),
  inspectSnapshots: plainView({
    input: SnapshotInspect.parametersSchema,
    run: inspectSnapshots,
  }),
  previewSnapshots: plainView({
    input: SnapshotPreview.parametersSchema,
    run: showSnapshots,
  }),
  savedSnapshots: plainView({
    input: SnapshotSaved.parametersSchema,
    run: savedSnapshotsOf,
  }),
};

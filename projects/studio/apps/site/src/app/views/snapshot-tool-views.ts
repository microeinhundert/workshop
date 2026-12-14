import type { Studio } from '#src/app/lib/studio-service.ts';
import { ComposeAttachSnapshot, SnapshotInspect, SnapshotPreview, SnapshotSaved, SnapshotSearch } from '#src/app/mcp/snapshot-tool-definitions.ts';
import { plainView } from '#src/app/views/linked-view.ts';

/**
 * The Snapshot Finder's tools an inbound adapter answers, with the view each answers with. Each use case reads the
 * person's saved search defaults and runs under their licence mode itself; no input carries one.
 */
export const SNAPSHOT_TOOL_VIEWS = {
  attachSnapshot: plainView({
    input: ComposeAttachSnapshot.parametersSchema,
    run: (studio: Studio, input) => {
      return studio.attachSnapshotScene(input);
    },
  }),
  findSnapshots: plainView({
    input: SnapshotSearch.parametersSchema,
    run: (studio: Studio, input) => {
      return studio.findSnapshots(input);
    },
  }),
  inspectSnapshots: plainView({
    input: SnapshotInspect.parametersSchema,
    run: (studio: Studio, input) => {
      return studio.inspectSnapshots(input);
    },
  }),
  previewSnapshots: plainView({
    input: SnapshotPreview.parametersSchema,
    run: (studio: Studio, input) => {
      return studio.showSnapshots(input);
    },
  }),
  savedSnapshots: plainView({
    input: SnapshotSaved.parametersSchema,
    run: (studio: Studio) => {
      return studio.readSavedSnapshots();
    },
  }),
};

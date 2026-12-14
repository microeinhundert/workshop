import { Toolkit } from 'effect/ai';

import { ComposeAttachSnapshot, SnapshotInspect, SnapshotPreview, SnapshotSaved, SnapshotSearch } from '#src/app/mcp/snapshot-tool-definitions.ts';
import {
  ComposeAttachImage,
  ComposeAttachImageUrl,
  ComposeCreate,
  ComposeDeleteDraft,
  ComposeDeleteGeneration,
  ComposeDeleteGroup,
  ComposeDraftState,
  ComposeEdit,
  ComposeGenerate,
  ComposeGenerateGroup,
  ComposeGenerations,
  ComposeGroupStatus,
  ComposeHistory,
  ComposeOpen,
  ComposePoll,
  ComposePollGroup,
  ComposeRead,
  ComposeRemoveReference,
  ComposeRepeat,
  ComposeRequestReference,
  ComposeResult,
  ComposeStageCatalog,
  ComposeStatus,
  ComposeUpdate,
} from '#src/app/mcp/tool-definitions.ts';
import { ComposeReportWidgetFailure } from '#src/app/mcp/widget-failure-tool-definition.ts';

/**
 * The tools whose results are plain JSON: the structured content, and its JSON text as the summary. Each needs a
 * handler in the handler map of `mcp-server.ts`, which the compiler checks by tool name.
 */
export const JsonTools = Toolkit.make(
  ComposeOpen,
  ComposeStatus,
  ComposeGenerations,
  ComposeDeleteDraft,
  ComposeDeleteGeneration,
  ComposeHistory,
  ComposeEdit,
  ComposeRepeat,
  ComposeDeleteGroup,
  ComposeStageCatalog,
  SnapshotSearch,
  SnapshotSaved,
  ComposeReportWidgetFailure,
);

/**
 * The tools whose results carry images, resource links, a narrower summary, a machine-readable failure or a card of
 * the widget (the draft card in `_meta.draftCard`, the result card in `_meta['studio/resultCard']`). Each needs
 * its entry in the content tool table of `content-tools.ts`, which the compiler checks by tool name.
 */
export const ContentToolkit = Toolkit.make(
  SnapshotInspect,
  SnapshotPreview,
  ComposeCreate,
  ComposeDraftState,
  ComposeAttachImage,
  ComposeAttachImageUrl,
  ComposeAttachSnapshot,
  ComposeRead,
  ComposeRemoveReference,
  ComposeRequestReference,
  ComposeResult,
  ComposePoll,
  ComposeUpdate,
  ComposeGenerate,
  ComposeGenerateGroup,
  ComposeGroupStatus,
  ComposePollGroup,
);

/**
 * The one list of public tools: adding a tool means listing it in one of the two toolkits above and writing its
 * handler. The server registers the two toolkits themselves (`studioTools` of `mcp-server.ts`); the tests that need
 * the full tool list read it here.
 */
export const StudioToolkit = Toolkit.merge(JsonTools, ContentToolkit);

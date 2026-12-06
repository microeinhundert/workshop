import { Toolkit } from 'effect/ai';

import { ComposeAttachSnapshot, SnapshotInspect, SnapshotPreview, SnapshotSaved, SnapshotSearch } from '#src/app/mcp/snapshot-tool-definitions.ts';
import {
  ComposeAttachImage,
  ComposeAttachImageUrl,
  ComposeCreate,
  ComposeDeleteGeneration,
  ComposeDeleteGroup,
  ComposeDraftState,
  ComposeEdit,
  ComposeGenerate,
  ComposeGenerateGroup,
  ComposeGenerations,
  ComposeGroupStatus,
  ComposeHistory,
  ComposeInspectImage,
  ComposeOpen,
  ComposePoll,
  ComposePollGroup,
  ComposeRead,
  ComposeRemoveReference,
  ComposeRepeat,
  ComposeRequestReference,
  ComposeResult,
  ComposeResultChunk,
  ComposeStageCatalog,
  ComposeStatus,
  ComposeUpdate,
} from '#src/app/mcp/tool-definitions.ts';

/**
 * The tools whose results are plain JSON: the structured content, and its JSON text as the summary. Each needs a handler
 * in the handler map of `mcp-server.ts`, which the compiler checks by tool name.
 */
export const JsonTools = Toolkit.make(ComposeOpen, ComposeStatus, ComposeGenerations, ComposeDeleteGeneration, ComposeHistory, ComposeEdit, ComposeGenerate, ComposeRepeat, ComposeDeleteGroup, ComposeStageCatalog, SnapshotSearch, SnapshotSaved);

/**
 * The tools whose results carry images, resource links, a narrower summary, a machine-readable failure or the draft
 * card of the widget (`_meta.draftCard`). Each needs
 * its entry in the content tool table of `content-tools.ts`, which the compiler checks by tool name.
 */
export const ContentToolkit = Toolkit.make(
  SnapshotInspect,
  SnapshotPreview,
  ComposeInspectImage,
  ComposeCreate,
  ComposeDraftState,
  ComposeAttachImage,
  ComposeAttachImageUrl,
  ComposeAttachSnapshot,
  ComposeRead,
  ComposeRemoveReference,
  ComposeRequestReference,
  ComposeResult,
  ComposeResultChunk,
  ComposePoll,
  ComposeUpdate,
  ComposeGenerateGroup,
  ComposeGroupStatus,
  ComposePollGroup,
);

/**
 * The one registry of public tools: adding a tool means listing it in one of the two toolkits above and writing its
 * handler. The server, its tests and every test that needs the full tool list derive from it.
 */
export const StudioToolkit = Toolkit.merge(JsonTools, ContentToolkit);

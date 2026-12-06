import { Struct } from 'effect';
import { Tool } from 'effect/ai';

import { ToolFailureSchema } from '#src/app/mcp/tool-failure-schema.ts';
import { OPEN_WORLD_TOOL, READING_OPEN_WORLD_TOOL, READING_TOOL } from '#src/app/mcp/tool-hints.ts';
import { TOOL_WIDGET_META } from '#src/app/mcp/widget-meta.ts';
import { DraftViewSchema } from '#src/features/drafts/model/draft-views.ts';
import { SnapshotCardIdsSchema, SnapshotCardSummarySchema } from '#src/features/snapshots/model/snapshot-card.ts';
import { SnapshotFindRequestSchema } from '#src/features/snapshots/model/snapshot-find-request.ts';
import { SnapshotFoundSchema } from '#src/features/snapshots/model/snapshot-found-page.ts';
import { SnapshotPreviewIdsSchema, SnapshotPreviewSummariesSchema } from '#src/features/snapshots/model/snapshot-preview.ts';
import { SavedSnapshotsSchema } from '#src/features/snapshots/model/snapshot-saved.ts';
import { SnapshotSceneRequestSchema } from '#src/features/snapshots/model/snapshot-scene-request.ts';

/**
 * What every snapshot tool says of the photographs it handles, so no tool is read as generating, charging or vouching
 * for authenticity.
 */
const SNAPSHOT_NOTICE =
  'Nothing is generated or charged. A snapshot is a provider photograph, never a verified camera original: its authenticity is only the evidence listed. Only the person’s saved licence mode applies, and no parameter changes it; no-derivatives and unknown licences are never included.';

/**
 * Searches the Snapshot Finder's providers for photographs to use as a scene.
 */
export const SnapshotSearch = Tool.make('snapshot_search', {
  description: `Search recent photographs of real places to use as a scene, under the person’s saved filters and licence mode: free text, a place and scene preset, orientation, indoors or outdoors, a minimum size in megapixels, and the cursor of the page to continue after. Returns up to 12 eligible snapshots, each with its snapshot ID, title, place and its evidence, capture date and its evidence, dimensions, licence class and authenticity status, plus the page’s warnings and nextCursor, which continues right after the last snapshot listed (a cursor older than about 10 minutes may repeat or skip a few results). A photograph may reappear on a later page, under another provider’s ID after a provider failed for a while: summaries with the same originKey are the same photograph. A provider that could not answer is named in the warnings, with its wait; the others’ snapshots still come. Before asking the person to choose, show the candidates with snapshot_preview so they see the photographs, not only their titles; judge candidates yourself with snapshot_inspect, then attach one with compose_attach_snapshot. ${SNAPSHOT_NOTICE}`,
  failure: ToolFailureSchema,
  parameters: SnapshotFindRequestSchema,
  success: SnapshotFoundSchema,
}).annotateMerge(READING_OPEN_WORLD_TOOL);

/**
 * Lists the snapshots the person saved.
 */
export const SnapshotSaved = Tool.make('snapshot_saved', {
  description: `Read the snapshots the person saved in the Snapshot Finder: their favorites and their collections (each with its name and its snapshots), newest first, as the same snapshot summaries snapshot_search returns, with how many favorites and collections there are. Lists are limited; notes says what a limit left out. Before asking the person to choose, show them with snapshot_preview so they see the photographs, not only their titles; use their snapshot IDs with snapshot_inspect and compose_attach_snapshot. ${SNAPSHOT_NOTICE}`,
  failure: ToolFailureSchema,
  success: SavedSnapshotsSchema,
}).annotateMerge(READING_TOOL);

/**
 * Shows the person previews of snapshots as a card in the chat, to choose among them.
 */
export const SnapshotPreview = Tool.make('snapshot_preview', {
  description: `Show the person one to 12 snapshots by their snapshot IDs (from snapshot_search, snapshot_saved or ones they pasted) as a card of thumbnails in the chat, each with its title and snapshot ID, so they can see the photographs and choose one by title or ID. Call it whenever you list snapshots for the person to choose from or ask which one they like; never ask them to choose from titles alone. The thumbnails reach the person only, not you: judge snapshots yourself with snapshot_inspect. Returns each snapshot in the order asked, with shown false and a note where its thumbnail could not be shown (its rights under the saved licence mode, a provider that does not hold it, or a preview that could not be prepared); the other snapshots still show. ${SNAPSHOT_NOTICE}`,
  failure: ToolFailureSchema,
  parameters: SnapshotCardIdsSchema,
  success: SnapshotCardSummarySchema,
})
  .annotateMerge(READING_OPEN_WORLD_TOOL)
  .annotate(Tool.Meta, TOOL_WIDGET_META);

/**
 * Gives the model previews of snapshots to judge them.
 */
export const SnapshotInspect = Tool.make('snapshot_inspect', {
  description: `Look at previews of one to 4 snapshot IDs, each an image of at most 1280 pixels on its longer side, to judge free space for a person, crowding and lighting before choosing a scene. The pixels arrive as image content of the result, one image per ID in the order asked for; the structured result is metadata only (each preview’s id, title, original size, mime and size). The person does not see them, so show candidates to the person with snapshot_preview. Fetched from the provider’s allowed hosts; an ID whose preview cannot be fetched or whose rights the saved licence mode refuses fails the call. ${SNAPSHOT_NOTICE}`,
  failure: ToolFailureSchema,
  parameters: SnapshotPreviewIdsSchema,
  success: SnapshotPreviewSummariesSchema,
}).annotateMerge(READING_OPEN_WORLD_TOOL);

/**
 * Attaches a snapshot as the scene of a draft, with where it came from.
 */
export const ComposeAttachSnapshot = Tool.make('compose_attach_snapshot', {
  description: `Attach a snapshot, by its snapshot ID from snapshot_search, snapshot_saved or one the person pasted, as the scene of an existing draft, replacing the scene it had. Checks the snapshot’s rights under the person’s saved licence mode before fetching its file, stores the photograph as an upright JPEG with its creator, licence and source page, and returns the updated draft. ${SNAPSHOT_NOTICE}`,
  failure: ToolFailureSchema,
  parameters: SnapshotSceneRequestSchema.mapFields(Struct.omit(['licenceMode'])),
  success: DraftViewSchema,
})
  .annotateMerge(OPEN_WORLD_TOOL)
  .annotate(Tool.Meta, TOOL_WIDGET_META);

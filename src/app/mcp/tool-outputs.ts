import { Effect, Record, Schema } from 'effect';
import { McpSchema } from 'effect/ai';

import { presentDraftImages, presentGallery, presentGroup, presentGroupDeletion, presentHistory, presentOverview, presentPoll, presentStoredResult } from '@/app/mcp/tool-presenter';
import { DraftReadSchema, DraftReadSummarySchema, DraftViewSchema, StudioOverviewSchema } from '@/features/drafts/model/draft-views';
import { GalleryPageSchema, HistoryPageSchema } from '@/features/generations/model/gallery-views';
import { GenerationDeletionSchema, PollOutcomeSchema, StoredResultSchema, SubmittedGenerationSchema, SubmittedGenerationSummarySchema } from '@/features/generations/model/generation-views';
import { BulkDeletionSchema, GroupProgressSchema, GroupStateSchema } from '@/features/generations/model/group-views';
import { ResultChunkPositionSchema, ResultChunkSchema } from '@/features/results/model/result-views';
import { OperationError, type StudioFailure } from '@/shared/model/errors';

/**
 * Encodes a presented value for one transport; an encoding failure means Studio built an invalid value.
 */
type Encode<Presented, Encoded> = (presented: Presented) => Effect.Effect<Encoded, OperationError>;

/**
 * How a tool's result reaches its clients: the links and payloads presentation adds, the JSON the Studio API
 * answers with, and the structured content, text summary and content blocks of the MCP result.
 */
interface OutputSpec<Value, Presented, Structured> {
  readonly api: Encode<Presented, string>;
  readonly blocks: (presented: Presented) => readonly McpSchema.ContentBlock[];
  readonly present: (value: Value, origin: string) => Effect.Effect<Presented, StudioFailure>;
  readonly structured: Encode<Presented, Structured>;
  readonly summary: Encode<Presented, string>;
}

/**
 * A tool's presented result: the Studio API's JSON text and the MCP tool result.
 */
export interface ToolReply {
  readonly json: string;
  readonly result: McpSchema.CallToolResult;
}

/**
 * Presents a tool's result for the public origin its links are built on.
 */
export type ToolOutput<Value> = (value: Value, origin: string) => Effect.Effect<ToolReply, StudioFailure>;

/**
 * Turns a schema encoding failure into the failure Studio reports for values it cannot present.
 */
const presentationFailure = (cause: Schema.SchemaError) => {
  return OperationError.make({ cause, message: 'Studio could not present the tool result' });
};

/**
 * Encodes values through a schema.
 */
const encodeWith = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  const encode = Schema.encodeEffect(schema);

  return (value: Type) => {
    return Effect.mapError(encode(value), presentationFailure);
  };
};

/**
 * Encodes values through a schema into JSON text.
 */
const encodeJsonWith = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return encodeWith(Schema.fromJsonString(schema));
};

/**
 * A result without extra MCP content blocks.
 */
const withoutBlocks = () => {
  return [];
};

/**
 * The encoders of a result that every transport sends alike.
 */
const uniformEncoders = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return { api: encodeJsonWith(schema), structured: encodeWith(schema), summary: encodeJsonWith(schema) };
};

/**
 * Builds a tool output from its presentation and encoders.
 */
const toolOutput = <Value, Presented, Structured>(spec: OutputSpec<Value, Presented, Structured>): ToolOutput<Value> => {
  return Effect.fnUntraced(function* (value: Value, origin: string) {
    const presented = yield* spec.present(value, origin);
    const json = yield* spec.api(presented);
    const structuredContent = yield* spec.structured(presented);
    const text = yield* spec.summary(presented);
    const content = [McpSchema.TextContent.make({ text }), ...spec.blocks(presented)];

    return { json, result: McpSchema.CallToolResult.make({ content, structuredContent }) };
  });
};

/**
 * A resource link to the private page of a generation group.
 */
const groupLink = (group: { readonly view_url: string }) => {
  return [
    McpSchema.ResourceLink.make({
      description: 'Open this private generation group to preview and download each original image.',
      mimeType: 'text/html',
      name: 'flux-generation-group',
      uri: group.view_url,
    }),
  ];
};

/**
 * A resource link to the private detail page of a finished result.
 */
const resultLink = (stored: { readonly result: { readonly view_url: string } }) => {
  return [
    McpSchema.ResourceLink.make({
      description: 'Open the private Studio detail page to preview and download the completed image.',
      mimeType: 'text/html',
      name: 'flux-composition',
      uri: stored.result.view_url,
    }),
  ];
};

/**
 * Inline image content for a read draft, so the model can see the saved references.
 */
const referenceImages = (draft: typeof DraftReadSchema.Type) => {
  return Record.collect(draft.images, (_slot, image) => {
    return McpSchema.ImageContent.make({ data: image.data, mimeType: image.mime });
  });
};

/**
 * A saved draft with its reference map.
 */
export const DRAFT_OUTPUT = toolOutput({ ...uniformEncoders(DraftViewSchema), blocks: withoutBlocks, present: Effect.succeed<typeof DraftViewSchema.Type> });

/**
 * A read draft; its reference images reach the model as image content rather than as text.
 */
export const DRAFT_READ_OUTPUT = toolOutput({
  api: encodeJsonWith(DraftReadSchema),
  blocks: referenceImages,
  present: presentDraftImages,
  structured: encodeWith(DraftReadSummarySchema),
  summary: encodeJsonWith(DraftReadSummarySchema),
});

/**
 * The Studio overview with its private page links.
 */
export const OVERVIEW_OUTPUT = toolOutput({ ...uniformEncoders(StudioOverviewSchema), blocks: withoutBlocks, present: presentOverview });

/**
 * One page of the gallery.
 */
export const GALLERY_OUTPUT = toolOutput({ ...uniformEncoders(GalleryPageSchema), blocks: withoutBlocks, present: presentGallery });

/**
 * One page of a draft's generation history.
 */
export const HISTORY_OUTPUT = toolOutput({ ...uniformEncoders(HistoryPageSchema), blocks: withoutBlocks, present: presentHistory });

/**
 * A submitted generation; the model never sees its BFL polling URL.
 */
export const SUBMISSION_OUTPUT = toolOutput({
  api: encodeJsonWith(SubmittedGenerationSchema),
  blocks: withoutBlocks,
  present: Effect.succeed<typeof SubmittedGenerationSchema.Type>,
  structured: encodeWith(SubmittedGenerationSummarySchema),
  summary: encodeJsonWith(SubmittedGenerationSummarySchema),
});

/**
 * The outcome of polling one generation.
 */
export const POLL_OUTPUT = toolOutput({ ...uniformEncoders(PollOutcomeSchema), blocks: withoutBlocks, present: presentPoll });

/**
 * A finished generation with a link to its private detail page.
 */
export const RESULT_OUTPUT = toolOutput({ ...uniformEncoders(StoredResultSchema), blocks: resultLink, present: presentStoredResult });

/**
 * One slice of a stored result; its base64 data stays out of the text summary.
 */
export const RESULT_CHUNK_OUTPUT = toolOutput({
  api: encodeJsonWith(ResultChunkSchema),
  blocks: withoutBlocks,
  present: Effect.succeed<typeof ResultChunkSchema.Type>,
  structured: encodeWith(ResultChunkSchema),
  summary: encodeJsonWith(ResultChunkPositionSchema),
});

/**
 * A generation group with a link to its private page; the model never sees the group's saved prompt.
 */
export const GROUP_OUTPUT = toolOutput({
  api: encodeJsonWith(GroupStateSchema),
  blocks: groupLink,
  present: presentGroup,
  structured: encodeWith(GroupProgressSchema),
  summary: encodeJsonWith(GroupProgressSchema),
});

/**
 * A deleted generation group.
 */
export const GROUP_DELETION_OUTPUT = toolOutput({ ...uniformEncoders(BulkDeletionSchema), blocks: withoutBlocks, present: presentGroupDeletion });

/**
 * A deleted individual generation.
 */
export const DELETION_OUTPUT = toolOutput({ ...uniformEncoders(GenerationDeletionSchema), blocks: withoutBlocks, present: Effect.succeed<typeof GenerationDeletionSchema.Type> });

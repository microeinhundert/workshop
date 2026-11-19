import { Effect, Schema } from 'effect';

import { logAttachmentFailed, logAttachmentStarted } from '@/app/mcp/attachment-diagnostics';
import { currentCaller } from '@/app/mcp/mcp-caller';
import {
  AttachImageInputSchema,
  ComposeAttachImage,
  ComposeBulkStatus,
  ComposeCreate,
  ComposeDeleteBulk,
  ComposeDeleteGeneration,
  ComposeEdit,
  ComposeGenerate,
  ComposeGenerateBulk,
  ComposeGenerations,
  ComposeHistory,
  ComposeOpen,
  ComposePoll,
  ComposePollBulk,
  ComposeRead,
  ComposeRemoveReference,
  ComposeResult,
  ComposeResultChunk,
  ComposeStatus,
  ComposeUpdate,
} from '@/app/mcp/tool-definitions';
import { presentDraftImages, presentGallery, presentGroup, presentGroupDeletion, presentHistory, presentOverview, presentPoll, presentStoredResult } from '@/app/mcp/tool-presenter';
import { CompositionService, type Studio, type UserPorts } from '@/app/studio-service';
import { DraftReadSchema, DraftViewSchema, StudioOverviewSchema } from '@/features/drafts/model/draft-views';
import { GalleryPageSchema, HistoryPageSchema } from '@/features/generations/model/gallery-views';
import { GenerationDeletionSchema, PollOutcomeSchema, StoredResultSchema, SubmittedGenerationSchema } from '@/features/generations/model/generation-views';
import { BulkDeletionSchema, GroupStateSchema } from '@/features/generations/model/group-views';
import { ResultChunkSchema } from '@/features/results/model/result-views';
import { domain } from '@/shared/lib/effects';
import { ValidationError } from '@/shared/model/domain-errors';
import { OperationError, type StudioFailure } from '@/shared/model/errors';
import { type GenerationRef, requireGenerationRef } from '@/shared/model/identity';

/**
 * Encodes a presented value for one transport; an encoding failure means Studio built an invalid value.
 */
export type Encode<Presented, Encoded> = (presented: Presented) => Effect.Effect<Encoded, OperationError>;

/**
 * A tool's result as the Studio API answers it, waiting for the public origin its links are built on.
 */
export type ToolResult = (origin: string) => Effect.Effect<{ readonly json: string }, StudioFailure>;

/**
 * What a tool does: decode its input, run its use case on the signed-in user's Studio, add the links and payloads
 * of its presentation, and encode the complete JSON the Studio API answers with.
 */
interface OperationSpec<Input, Value, Presented> {
  readonly api: Encode<Presented, string>;
  readonly input: Schema.Decoder<Input>;
  readonly present: (value: Value, origin: string) => Effect.Effect<Presented, StudioFailure>;
  readonly run: (studio: Studio, input: Input) => Effect.Effect<Value, StudioFailure, UserPorts>;
}

/**
 * A tool as its operation knows it: by its name.
 */
interface NamedTool {
  readonly name: string;
}

/**
 * Turns a schema encoding failure into the failure Studio reports for values it cannot present.
 */
const presentationFailure = (cause: Schema.SchemaError) => {
  return OperationError.make({ cause, message: 'Studio could not present the tool result' });
};

/**
 * Encodes values through a schema's JSON codec.
 */
export const encodeWith = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  const encode = Schema.encodeEffect(Schema.toCodecJson(schema));

  return (value: Type) => {
    return Effect.mapError(encode(value), presentationFailure);
  };
};

/**
 * Encodes values through a schema into JSON text.
 */
export const encodeJsonWith = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  const encode = Schema.encodeEffect(Schema.fromJsonString(schema));

  return (value: Type) => {
    return Effect.mapError(encode(value), presentationFailure);
  };
};

/**
 * Presents a value as it is.
 */
const unchanged = <Value>(value: Value) => {
  return Effect.succeed(value);
};

/**
 * The validation message for undecodable tool input; attachments list every field because clients most often
 * get those arguments wrong.
 */
const invalidArgumentsMessage = (name: string) => {
  if (name === ComposeAttachImage.name) {
    return 'Invalid draft_id, role, file, reference_key, or purpose for compose_attach_image';
  }

  return `Invalid arguments for ${name}`;
};

/**
 * Runs a tool's use case on the Studio facade.
 */
const performWith = <Input, Value>(run: OperationSpec<Input, Value, unknown>['run']) => {
  return Effect.fnUntraced(function* (input: Input) {
    const studio = yield* CompositionService;

    return yield* run(studio, input);
  });
};

/**
 * Presents a tool's use case result for the Studio API on the public origin its links are built on.
 */
const answerWith = <Input, Value, Presented>(spec: OperationSpec<Input, Value, Presented>, value: Value): ToolResult => {
  return Effect.fnUntraced(function* (origin: string) {
    const presented = yield* spec.present(value, origin);
    const json = yield* spec.api(presented);

    return { json };
  });
};

/**
 * Invokes a tool for the Studio API with raw JSON arguments, decoded once at the boundary.
 */
const invokeWith = <Input, Value, Presented>(name: string, spec: OperationSpec<Input, Value, Presented>) => {
  const decode = Schema.decodeUnknownEffect(spec.input);
  const perform = performWith(spec.run);

  return Effect.fn('Mcp.dispatch')(function* (input: Schema.JsonObject) {
    const decoded = yield* Effect.mapError(decode(input), () => {
      return ValidationError.make({ message: invalidArgumentsMessage(name) });
    });

    const value = yield* perform(decoded);

    return answerWith(spec, value);
  });
};

/**
 * Builds a tool's operation: its use case runs on the facade, and the Studio API invokes it with raw JSON arguments.
 */
const operation = <Input, Value, Presented>(tool: NamedTool, spec: OperationSpec<Input, Value, Presented>) => {
  return { ...spec, invoke: invokeWith(tool.name, spec), perform: performWith(spec.run) };
};

/**
 * A tool's operation.
 */
export type Operation<Input, Value, Presented> = ReturnType<typeof operation<Input, Value, Presented>>;

/**
 * Builds the operation of a tool whose use case result needs no presentation.
 */
const plainOperation = <Input, Value>(tool: NamedTool, spec: Omit<OperationSpec<Input, Value, Value>, 'present'>) => {
  return operation(tool, { ...spec, present: unchanged<Value> });
};

/**
 * Runs a tool's operation for the caller of the current MCP request and presents its result on the caller's origin.
 */
export const respond = Effect.fnUntraced(function* <Input, Value, Presented>(tool: Operation<Input, Value, Presented>, input: Input) {
  const caller = yield* currentCaller;
  const value = yield* caller.provide(tool.perform(input));

  return yield* tool.present(value, caller.origin);
});

/**
 * Runs a use case on the generation that the input addresses by `draft_id` and `request_id`.
 */
const forGeneration = <Input extends { readonly draft_id: string; readonly request_id: string }, Value>(action: (studio: Studio, ref: GenerationRef, input: Input) => Effect.Effect<Value, StudioFailure, UserPorts>) => {
  return Effect.fnUntraced(function* (studio: Studio, input: Input) {
    const ref = yield* domain(() => {
      return requireGenerationRef(input.draft_id, input.request_id);
    });

    return yield* action(studio, ref, input);
  });
};

/**
 * Attaches a chat photo, logging the shape of its file input and, on failure, the attachment diagnostics.
 */
const attachImage = Effect.fnUntraced(function* (studio: Studio, input: typeof AttachImageInputSchema.Type) {
  yield* logAttachmentStarted(input.file);

  return yield* studio.attachImage(input.draft_id, input).pipe(Effect.tapError(logAttachmentFailed));
});

/**
 * Prepares a fresh-version draft from the completed version the input names as its source.
 */
const edit = Effect.fnUntraced(function* (studio: Studio, input: typeof ComposeEdit.parametersSchema.Type) {
  const ref = yield* domain(() => {
    return requireGenerationRef(input.draft_id, input.source_request_id);
  });

  return yield* studio.edit(ref, input.instruction);
});

/**
 * The JSON of a saved draft with its reference map.
 */
const DRAFT_JSON = encodeJsonWith(DraftViewSchema);

/**
 * The JSON of a generation group, including its saved prompt.
 */
const GROUP_JSON = encodeJsonWith(GroupStateSchema);

/**
 * The JSON of the Studio overview.
 */
const OVERVIEW_JSON = encodeJsonWith(StudioOverviewSchema);

/**
 * Every public tool's operation, by tool name.
 */
export const TOOL_OPERATIONS = {
  compose_attach_image: plainOperation(ComposeAttachImage, { api: DRAFT_JSON, input: AttachImageInputSchema, run: attachImage }),
  compose_bulk_status: operation(ComposeBulkStatus, {
    api: GROUP_JSON,
    input: ComposeBulkStatus.parametersSchema,
    present: presentGroup,
    run: forGeneration((studio, ref) => {
      return studio.bulkStatus(ref);
    }),
  }),
  compose_create: plainOperation(ComposeCreate, {
    api: DRAFT_JSON,
    input: ComposeCreate.parametersSchema,
    run: (studio) => {
      return studio.create();
    },
  }),
  compose_delete_bulk: operation(ComposeDeleteBulk, {
    api: encodeJsonWith(BulkDeletionSchema),
    input: ComposeDeleteBulk.parametersSchema,
    present: presentGroupDeletion,
    run: forGeneration((studio, ref) => {
      return studio.deleteBulk(ref);
    }),
  }),
  compose_delete_generation: plainOperation(ComposeDeleteGeneration, {
    api: encodeJsonWith(GenerationDeletionSchema),
    input: ComposeDeleteGeneration.parametersSchema,
    run: forGeneration((studio, ref) => {
      return studio.deleteGeneration(ref);
    }),
  }),
  compose_edit: plainOperation(ComposeEdit, { api: DRAFT_JSON, input: ComposeEdit.parametersSchema, run: edit }),
  compose_generate: plainOperation(ComposeGenerate, {
    api: encodeJsonWith(SubmittedGenerationSchema),
    input: ComposeGenerate.parametersSchema,
    run: forGeneration((studio, ref) => {
      return studio.generate(ref);
    }),
  }),
  compose_generate_bulk: operation(ComposeGenerateBulk, {
    api: GROUP_JSON,
    input: ComposeGenerateBulk.parametersSchema,
    present: presentGroup,
    run: forGeneration((studio, ref, input) => {
      return studio.generateBulk(ref, input.count);
    }),
  }),
  compose_generations: operation(ComposeGenerations, {
    api: encodeJsonWith(GalleryPageSchema),
    input: ComposeGenerations.parametersSchema,
    present: presentGallery,
    run: (studio, input) => {
      return studio.listGenerations(input.cursor);
    },
  }),
  compose_history: operation(ComposeHistory, {
    api: encodeJsonWith(HistoryPageSchema),
    input: ComposeHistory.parametersSchema,
    present: presentHistory,
    run: (studio, input) => {
      return studio.history(input.draft_id, input.cursor);
    },
  }),
  compose_open: operation(ComposeOpen, {
    api: OVERVIEW_JSON,
    input: ComposeOpen.parametersSchema,
    present: presentOverview,
    run: (studio, input) => {
      return studio.status(input.draft_id);
    },
  }),
  compose_poll: operation(ComposePoll, {
    api: encodeJsonWith(PollOutcomeSchema),
    input: ComposePoll.parametersSchema,
    present: presentPoll,
    run: forGeneration((studio, ref, input) => {
      return studio.waitForGeneration(ref, input.wait_seconds);
    }),
  }),
  compose_poll_bulk: operation(ComposePollBulk, {
    api: GROUP_JSON,
    input: ComposePollBulk.parametersSchema,
    present: presentGroup,
    run: forGeneration((studio, ref, input) => {
      return studio.pollBulk(ref, input.poll_cursor);
    }),
  }),
  compose_read: operation(ComposeRead, {
    api: encodeJsonWith(DraftReadSchema),
    input: ComposeRead.parametersSchema,
    present: presentDraftImages,
    run: (studio, input) => {
      return studio.read(input.draft_id);
    },
  }),
  compose_remove_reference: plainOperation(ComposeRemoveReference, {
    api: DRAFT_JSON,
    input: ComposeRemoveReference.parametersSchema,
    run: (studio, input) => {
      return studio.removeReference(input.draft_id, input.reference_key);
    },
  }),
  compose_result: operation(ComposeResult, {
    api: encodeJsonWith(StoredResultSchema),
    input: ComposeResult.parametersSchema,
    present: presentStoredResult,
    run: forGeneration((studio, ref) => {
      return studio.result(ref);
    }),
  }),
  compose_result_chunk: plainOperation(ComposeResultChunk, {
    api: encodeJsonWith(ResultChunkSchema),
    input: ComposeResultChunk.parametersSchema,
    run: forGeneration((studio, ref, input) => {
      return studio.resultChunk(ref, input.offset);
    }),
  }),
  compose_status: operation(ComposeStatus, {
    api: OVERVIEW_JSON,
    input: ComposeStatus.parametersSchema,
    present: presentOverview,
    run: (studio) => {
      return studio.status();
    },
  }),
  compose_update: plainOperation(ComposeUpdate, {
    api: DRAFT_JSON,
    input: ComposeUpdate.parametersSchema,
    run: (studio, input) => {
      return studio.update(input.draft_id, input);
    },
  }),
};

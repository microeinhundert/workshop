import { Effect, flow, Schema } from 'effect';

import { logAttachmentFailed, logAttachmentStarted } from '@/app/mcp/attachment-diagnostics';
import { currentCaller, reportingDefects } from '@/app/mcp/mcp-caller';
import {
  AttachImageInputSchema,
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
import { domain } from '@/shared/lib/effects';
import { OperationError, type StudioFailure } from '@/shared/model/errors';
import { type GenerationAddressSchema, type GenerationRef, requireGenerationAddress, requireGenerationRef } from '@/shared/model/identity';

/**
 * Encodes a presented value for one transport; an encoding failure means Studio built an invalid value.
 */
export type Encode<Presented, Encoded> = (presented: Presented) => Effect.Effect<Encoded, OperationError>;

/**
 * What a tool does: decode its input, run its use case on the signed-in user's Studio and add the links and
 * payloads of its presentation.
 */
interface OperationSpec<Input, Value, Presented> {
  readonly input: Schema.Decoder<Input>;
  readonly present: (value: Value, origin: string) => Effect.Effect<Presented, StudioFailure>;
  readonly run: (studio: Studio, input: Input) => Effect.Effect<Value, StudioFailure, UserPorts>;
}

/**
 * A tool whose presentation only adds links on the caller's origin, which needs no effect.
 */
interface LinkedOperationSpec<Input, Value, Linked> extends Omit<OperationSpec<Input, Value, Linked>, 'present'> {
  readonly link: (value: Value, origin: string) => Linked;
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
 * Runs a tool's use case on the Studio facade.
 */
const performWith = <Input, Value>(run: OperationSpec<Input, Value, unknown>['run']) => {
  return (input: Input) => {
    return CompositionService.use((studio) => {
      return run(studio, input);
    });
  };
};

/**
 * Builds a tool's operation, whose use case runs on the facade.
 */
const operation = <Input, Value, Presented>(spec: OperationSpec<Input, Value, Presented>) => {
  return { ...spec, perform: performWith(spec.run) };
};

/**
 * A tool's operation.
 */
export type Operation<Input, Value, Presented> = ReturnType<typeof operation<Input, Value, Presented>>;

/**
 * Builds the operation of a tool whose use case result needs no presentation.
 */
const plainOperation = <Input, Value>(spec: Omit<OperationSpec<Input, Value, Value>, 'present'>) => {
  return operation({ ...spec, present: Effect.succeed<Value> });
};

/**
 * Builds the operation of a tool whose result is presented by adding the links of the caller's origin.
 */
const linkedOperation = <Input, Value, Linked>({ link, ...spec }: LinkedOperationSpec<Input, Value, Linked>) => {
  return operation({ ...spec, present: flow(link, Effect.succeed) });
};

/**
 * Runs a tool's operation for the caller of the current MCP request and presents its result on the caller's origin.
 */
export const respond = Effect.fnUntraced(function* <Input, Value, Presented>(tool: Operation<Input, Value, Presented>, input: Input) {
  const caller = yield* currentCaller;
  const value = yield* caller.provide(tool.perform(input));

  return yield* tool.present(value, caller.origin);
}, reportingDefects);

/**
 * Runs a use case on the generation that the input addresses by `draft_id` and `request_id`.
 */
const forGeneration = <Input extends typeof GenerationAddressSchema.Type, Value>(action: (studio: Studio, ref: GenerationRef, input: Input) => Effect.Effect<Value, StudioFailure, UserPorts>) => {
  return Effect.fnUntraced(function* (studio: Studio, input: Input) {
    const ref = yield* domain(() => {
      return requireGenerationAddress(input);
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
 * Every public tool's operation, by tool name.
 */
export const TOOL_OPERATIONS = {
  compose_attach_image: plainOperation({ input: AttachImageInputSchema, run: attachImage }),
  compose_bulk_status: linkedOperation({
    input: ComposeBulkStatus.parametersSchema,
    link: presentGroup,
    run: forGeneration((studio, ref) => {
      return studio.bulkStatus(ref);
    }),
  }),
  compose_create: plainOperation({
    input: ComposeCreate.parametersSchema,
    run: (studio) => {
      return studio.create();
    },
  }),
  compose_delete_bulk: linkedOperation({
    input: ComposeDeleteBulk.parametersSchema,
    link: presentGroupDeletion,
    run: forGeneration((studio, ref) => {
      return studio.deleteBulk(ref);
    }),
  }),
  compose_delete_generation: plainOperation({
    input: ComposeDeleteGeneration.parametersSchema,
    run: forGeneration((studio, ref) => {
      return studio.deleteGeneration(ref);
    }),
  }),
  compose_edit: plainOperation({ input: ComposeEdit.parametersSchema, run: edit }),
  compose_generate: plainOperation({
    input: ComposeGenerate.parametersSchema,
    run: forGeneration((studio, ref) => {
      return studio.generate(ref);
    }),
  }),
  compose_generate_bulk: linkedOperation({
    input: ComposeGenerateBulk.parametersSchema,
    link: presentGroup,
    run: forGeneration((studio, ref, input) => {
      return studio.generateBulk(ref, input.count);
    }),
  }),
  compose_generations: linkedOperation({
    input: ComposeGenerations.parametersSchema,
    link: presentGallery,
    run: (studio, input) => {
      return studio.listGenerations(input.cursor);
    },
  }),
  compose_history: linkedOperation({
    input: ComposeHistory.parametersSchema,
    link: presentHistory,
    run: (studio, input) => {
      return studio.history(input.draft_id, input.cursor);
    },
  }),
  compose_open: linkedOperation({
    input: ComposeOpen.parametersSchema,
    link: presentOverview,
    run: (studio, input) => {
      return studio.status(input.draft_id);
    },
  }),
  compose_poll: linkedOperation({
    input: ComposePoll.parametersSchema,
    link: presentPoll,
    run: forGeneration((studio, ref, input) => {
      return studio.waitForGeneration(ref, input.wait_seconds);
    }),
  }),
  compose_poll_bulk: linkedOperation({
    input: ComposePollBulk.parametersSchema,
    link: presentGroup,
    run: forGeneration((studio, ref, input) => {
      return studio.pollBulk(ref, input.poll_cursor);
    }),
  }),
  compose_read: operation({
    input: ComposeRead.parametersSchema,
    present: presentDraftImages,
    run: (studio, input) => {
      return studio.read(input.draft_id);
    },
  }),
  compose_remove_reference: plainOperation({
    input: ComposeRemoveReference.parametersSchema,
    run: (studio, input) => {
      return studio.removeReference(input.draft_id, input.reference_key);
    },
  }),
  compose_result: linkedOperation({
    input: ComposeResult.parametersSchema,
    link: presentStoredResult,
    run: forGeneration((studio, ref) => {
      return studio.result(ref);
    }),
  }),
  compose_result_chunk: plainOperation({
    input: ComposeResultChunk.parametersSchema,
    run: forGeneration((studio, ref, input) => {
      return studio.resultChunk(ref, input.offset);
    }),
  }),
  compose_status: linkedOperation({
    input: ComposeStatus.parametersSchema,
    link: presentOverview,
    run: (studio) => {
      return studio.status();
    },
  }),
  compose_update: plainOperation({
    input: ComposeUpdate.parametersSchema,
    run: (studio, input) => {
      return studio.update(input.draft_id, input);
    },
  }),
};

import { Effect, Schema } from 'effect';

import { UnknownToolError } from '@/app/http/errors';
import { type ToolName, toolSchemas } from '@/app/mcp/tool-contracts';
import { TOOL_NAMES } from '@/app/mcp/tool-metadata';
import {
  DELETION_OUTPUT,
  DRAFT_OUTPUT,
  DRAFT_READ_OUTPUT,
  GALLERY_OUTPUT,
  GROUP_DELETION_OUTPUT,
  GROUP_OUTPUT,
  HISTORY_OUTPUT,
  OVERVIEW_OUTPUT,
  POLL_OUTPUT,
  RESULT_CHUNK_OUTPUT,
  RESULT_OUTPUT,
  SUBMISSION_OUTPUT,
  type ToolOutput,
  type ToolReply,
} from '@/app/mcp/tool-outputs';
import { CompositionService, type Studio, type StudioRequirements, type UserPorts } from '@/app/studio-service';
import { domain } from '@/shared/lib/effects';
import { measureToolCall } from '@/shared/lib/observability';
import { ValidationError } from '@/shared/model/domain-errors';
import type { StudioFailure } from '@/shared/model/errors';
import { type GenerationRef, requireGenerationRef } from '@/shared/model/identity';

/**
 * The arguments object of a tool call, decoded from the request's JSON body.
 */
export type ToolArguments = Schema.JsonObject;

/**
 * A tool's work on the facade, run on the signed-in user's repositories.
 */
type ToolOperation<Value> = Effect.Effect<Value, StudioFailure, UserPorts>;

/**
 * A tool's result, waiting for the public origin its links are built on.
 */
export type ToolResult = (origin: string) => Effect.Effect<ToolReply, StudioFailure>;

/**
 * Runs one named tool with its raw arguments.
 */
type ToolHandler = (name: ToolName, input: ToolArguments) => Effect.Effect<ToolResult, StudioFailure, StudioRequirements>;

/**
 * The validation message for undecodable tool input; attachments list every field
 * because clients most often get those arguments wrong.
 */
const invalidArgumentsMessage = (name: ToolName) => {
  if (name === 'compose_attach_image') {
    return 'Invalid draft_id, role, file, reference_key, or purpose for compose_attach_image';
  }

  return `Invalid arguments for ${name}`;
};

/**
 * Decode once at the boundary, then execute an operation with narrowed input and keep its result for presentation.
 */
const inputTool = <Input, Value>(schema: Schema.Decoder<Input>, output: ToolOutput<Value>, action: (studio: Studio, input: Input) => ToolOperation<Value>): ToolHandler => {
  return Effect.fn('Mcp.dispatch')(function* (name: ToolName, input: ToolArguments) {
    const decoded = yield* Schema.decodeEffect(schema)(input).pipe(
      Effect.mapError(() => {
        return ValidationError.make({ message: invalidArgumentsMessage(name) });
      }),
    );

    const studio = yield* CompositionService;
    const value = yield* action(studio, decoded);

    return (origin: string) => {
      return output(value, origin);
    };
  });
};

/**
 * Like `inputTool`, for tools addressing one generation by `draft_id` and `request_id`.
 */
const referenceTool = <Input extends { readonly draft_id: string; readonly request_id: string }, Value>(
  schema: Schema.Decoder<Input>,
  output: ToolOutput<Value>,
  action: (studio: Studio, ref: GenerationRef, input: Input) => ToolOperation<Value>,
): ToolHandler => {
  return inputTool(schema, output, (studio, input) => {
    return Effect.gen(function* () {
      const ref = yield* domain(() => {
        return requireGenerationRef(input.draft_id, input.request_id);
      });

      return yield* action(studio, ref, input);
    });
  });
};

/**
 * Exhaustive registration: adding a public tool requires its typed implementation.
 */
const TOOL_HANDLERS = {
  compose_attach_image: inputTool(toolSchemas.compose_attach_image, DRAFT_OUTPUT, (studio, input) => {
    return studio.attachImage(input.draft_id, input);
  }),
  compose_bulk_status: referenceTool(toolSchemas.compose_bulk_status, GROUP_OUTPUT, (studio, ref) => {
    return studio.bulkStatus(ref);
  }),
  compose_create: inputTool(toolSchemas.compose_create, DRAFT_OUTPUT, (studio) => {
    return studio.create();
  }),
  compose_delete_bulk: referenceTool(toolSchemas.compose_delete_bulk, GROUP_DELETION_OUTPUT, (studio, ref) => {
    return studio.deleteBulk(ref);
  }),
  compose_delete_generation: referenceTool(toolSchemas.compose_delete_generation, DELETION_OUTPUT, (studio, ref) => {
    return studio.deleteGeneration(ref);
  }),
  compose_edit: inputTool(toolSchemas.compose_edit, DRAFT_OUTPUT, (studio, input) => {
    return Effect.gen(function* () {
      const ref = yield* domain(() => {
        return requireGenerationRef(input.draft_id, input.source_request_id);
      });

      return yield* studio.edit(ref, input.instruction);
    });
  }),
  compose_generate: referenceTool(toolSchemas.compose_generate, SUBMISSION_OUTPUT, (studio, ref) => {
    return studio.generate(ref);
  }),
  compose_generate_bulk: referenceTool(toolSchemas.compose_generate_bulk, GROUP_OUTPUT, (studio, ref, input) => {
    return studio.generateBulk(ref, input.count);
  }),
  compose_generations: inputTool(toolSchemas.compose_generations, GALLERY_OUTPUT, (studio, input) => {
    return studio.listGenerations(input.cursor);
  }),
  compose_history: inputTool(toolSchemas.compose_history, HISTORY_OUTPUT, (studio, input) => {
    return studio.history(input.draft_id, input.cursor);
  }),
  compose_open: inputTool(toolSchemas.compose_open, OVERVIEW_OUTPUT, (studio, input) => {
    return studio.status(input.draft_id);
  }),
  compose_poll: referenceTool(toolSchemas.compose_poll, POLL_OUTPUT, (studio, ref, input) => {
    return studio.waitForGeneration(ref, input.wait_seconds);
  }),
  compose_poll_bulk: referenceTool(toolSchemas.compose_poll_bulk, GROUP_OUTPUT, (studio, ref, input) => {
    return studio.pollBulk(ref, input.poll_cursor);
  }),
  compose_read: inputTool(toolSchemas.compose_read, DRAFT_READ_OUTPUT, (studio, input) => {
    return studio.read(input.draft_id);
  }),
  compose_remove_reference: inputTool(toolSchemas.compose_remove_reference, DRAFT_OUTPUT, (studio, input) => {
    return studio.removeReference(input.draft_id, input.reference_key);
  }),
  compose_result: referenceTool(toolSchemas.compose_result, RESULT_OUTPUT, (studio, ref) => {
    return studio.result(ref);
  }),
  compose_result_chunk: referenceTool(toolSchemas.compose_result_chunk, RESULT_CHUNK_OUTPUT, (studio, ref, input) => {
    return studio.resultChunk(ref, input.offset);
  }),
  compose_status: inputTool(toolSchemas.compose_status, OVERVIEW_OUTPUT, (studio) => {
    return studio.status();
  }),
  compose_update: inputTool(toolSchemas.compose_update, DRAFT_OUTPUT, (studio, input) => {
    return studio.update(input.draft_id, input);
  }),
} satisfies Record<ToolName, ToolHandler>;

/**
 * Whether a requested name is one of the public tools; inherited object keys such as `toString` are not.
 */
const isToolName = Schema.is(Schema.Literals(TOOL_NAMES));

/**
 * Dispatches a tool call by name and measures it on the tool metrics; unknown names fail with `UnknownToolError`.
 */
export const invokeTool = Effect.fn('Mcp.invoke')(function* (name: string, input: ToolArguments = {}) {
  if (!isToolName(name)) {
    return yield* UnknownToolError.make({ message: 'Unknown tool' });
  }

  return yield* measureToolCall(name, TOOL_HANDLERS[name](name, input));
});

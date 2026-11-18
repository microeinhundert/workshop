import { Effect, Schema } from 'effect';
import { GenerationRef } from '../../domain/identity.ts';
import { ValidationError } from '../../domain/errors.ts';
import { domain } from '../../application/effects.ts';
import {
  CompositionService,
  type Studio,
} from '../../application/composition-service.ts';
import type { Operation } from '../../application/ports.ts';
import type { StudioData } from '../../application/transport-data.ts';
import { UnknownToolError } from './errors.ts';
import { toolSchemas, type ToolName } from './tool-contracts.ts';

type ToolHandler = (
  name: ToolName,
  input: unknown,
) => Effect.Effect<
  StudioData,
  import('../../application/errors.ts').StudioFailure,
  CompositionService
>;

/** Decode once at the boundary, then execute an operation with narrowed input. */
function inputTool<A>(
  schema: Schema.Decoder<A>,
  action: (studio: Studio, input: A) => Operation<StudioData>,
): ToolHandler {
  return Effect.fn('Mcp.dispatch')(function* (name: ToolName, input: unknown) {
    const args = yield* Schema.decodeUnknownEffect(schema)(input).pipe(
      Effect.mapError(
        () =>
          new ValidationError(
            name === 'compose_attach_image'
              ? 'Invalid draft_id, role, file, reference_key, or purpose for compose_attach_image'
              : `Invalid arguments for ${name}`,
          ),
      ),
    );
    return yield* action(yield* CompositionService, args);
  });
}
function referenceTool<A extends { draft_id: string; request_id: string }>(
  schema: Schema.Decoder<A>,
  action: (studio: Studio, ref: GenerationRef, input: A) => Operation<StudioData>,
): ToolHandler {
  return inputTool(schema, (studio, input) =>
    Effect.gen(function* () {
      const ref = yield* domain(() =>
        GenerationRef.make(input.draft_id, input.request_id),
      );
      return yield* action(studio, ref, input);
    }),
  );
}

/** Exhaustive registration: adding a public tool requires its typed implementation. */
const handlers = {
  compose_open: inputTool(toolSchemas.compose_open, (studio, input) =>
    studio.status(input.draft_id),
  ),
  compose_status: inputTool(toolSchemas.compose_status, (studio) => studio.status()),
  compose_create: inputTool(toolSchemas.compose_create, (studio) => studio.create()),
  compose_generations: inputTool(toolSchemas.compose_generations, (studio, input) =>
    studio.listGenerations(input.cursor),
  ),
  compose_read: inputTool(toolSchemas.compose_read, (studio, input) =>
    studio.read(input.draft_id),
  ),
  compose_attach_image: inputTool(toolSchemas.compose_attach_image, (studio, input) =>
    studio.attachImage(input.draft_id, input),
  ),
  compose_remove_reference: inputTool(
    toolSchemas.compose_remove_reference,
    (studio, input) => studio.removeReference(input.draft_id, input.reference_key),
  ),
  compose_update: inputTool(toolSchemas.compose_update, (studio, input) =>
    studio.update(input.draft_id, input),
  ),
  compose_history: inputTool(toolSchemas.compose_history, (studio, input) =>
    studio.history(input.draft_id, input.cursor),
  ),
  compose_edit: inputTool(toolSchemas.compose_edit, (studio, input) =>
    Effect.gen(function* () {
      const ref = yield* domain(() =>
        GenerationRef.make(input.draft_id, input.source_request_id),
      );
      return yield* studio.edit(ref, input.instruction);
    }),
  ),
  compose_generate: referenceTool(toolSchemas.compose_generate, (studio, ref) =>
    studio.generate(ref),
  ),
  compose_generate_bulk: referenceTool(
    toolSchemas.compose_generate_bulk,
    (studio, ref, input) => studio.generateBulk(ref, input.count),
  ),
  compose_bulk_status: referenceTool(toolSchemas.compose_bulk_status, (studio, ref) =>
    studio.bulkStatus(ref),
  ),
  compose_poll_bulk: referenceTool(
    toolSchemas.compose_poll_bulk,
    (studio, ref, input) => studio.pollBulk(ref, input.poll_cursor),
  ),
  compose_poll: referenceTool(toolSchemas.compose_poll, (studio, ref, input) =>
    studio.waitForGeneration(ref, input.wait_seconds),
  ),
  compose_result: referenceTool(toolSchemas.compose_result, (studio, ref) =>
    studio.result(ref),
  ),
  compose_result_chunk: referenceTool(
    toolSchemas.compose_result_chunk,
    (studio, ref, input) => studio.resultChunk(ref, input.offset),
  ),
  compose_delete_bulk: referenceTool(toolSchemas.compose_delete_bulk, (studio, ref) =>
    studio.deleteBulk(ref),
  ),
  compose_delete_generation: referenceTool(
    toolSchemas.compose_delete_generation,
    (studio, ref) => studio.deleteGeneration(ref),
  ),
} satisfies Record<ToolName, ToolHandler>;

function isToolName(name: string): name is ToolName {
  return Object.hasOwn(handlers, name);
}
export const invokeTool = Effect.fn('Mcp.invoke')(function* (
  name: string,
  input: unknown = {},
) {
  if (!isToolName(name))
    return yield* Effect.fail(new UnknownToolError('Unknown tool'));
  return yield* handlers[name](name, input);
});

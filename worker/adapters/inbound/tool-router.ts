import { Effect, Schema } from 'effect';
import { GenerationRef } from '../../domain/identity.ts';
import { ValidationError } from '../../domain/errors.ts';
import { domain } from '../../application/effects.ts';
import { CompositionService } from '../../application/composition-service.ts';
import type { StudioFailure } from '../../application/errors.ts';
import type { StudioData } from '../../application/transport-data.ts';
import { UnknownToolError } from './errors.ts';
import { toolSchemas, type ToolName } from './tool-contracts.ts';
const decode = <A>(name: string, schema: Schema.Decoder<A>, input: unknown) =>
  Schema.decodeUnknownEffect(schema)(input).pipe(
    Effect.mapError(
      () =>
        new ValidationError(
          name === 'compose_attach_image'
            ? 'Invalid draft_id, role, file, reference_key, or purpose for compose_attach_image'
            : `Invalid arguments for ${name}`,
        ),
    ),
  );
/** Schemas narrow unknown tool input before typed use-case dispatch. */
export const invokeTool = Effect.fn('Mcp.invoke')(function* (
  name: string,
  input: unknown = {},
): Effect.fn.Return<StudioData, StudioFailure | UnknownToolError, CompositionService> {
  if (!Object.hasOwn(toolSchemas, name))
    return yield* Effect.fail(new UnknownToolError('Unknown tool'));
  const service = yield* CompositionService;
  switch (name as ToolName) {
    case 'compose_open': {
      const a = yield* decode(name, toolSchemas.compose_open, input);
      return yield* service.status(a.draft_id);
    }
    case 'compose_status':
      return yield* service.status();
    case 'compose_create':
      return yield* service.create();
    case 'compose_generations': {
      const a = yield* decode(name, toolSchemas.compose_generations, input);
      return yield* service.listGenerations(a.cursor);
    }
    case 'compose_read': {
      const a = yield* decode(name, toolSchemas.compose_read, input);
      return yield* service.read(a.draft_id);
    }
    case 'compose_attach_image': {
      const a = yield* decode(name, toolSchemas.compose_attach_image, input);
      return yield* service.attachImage(a.draft_id, a);
    }
    case 'compose_remove_reference': {
      const a = yield* decode(name, toolSchemas.compose_remove_reference, input);
      return yield* service.removeReference(a.draft_id, a.reference_key);
    }
    case 'compose_update': {
      const a = yield* decode(name, toolSchemas.compose_update, input);
      return yield* service.update(a.draft_id, a);
    }
    case 'compose_history': {
      const a = yield* decode(name, toolSchemas.compose_history, input);
      return yield* service.history(a.draft_id, a.cursor);
    }
    case 'compose_edit': {
      const a = yield* decode(name, toolSchemas.compose_edit, input);
      const ref = yield* domain(() =>
        GenerationRef.make(a.draft_id, a.source_request_id),
      );
      return yield* service.edit(ref, a.instruction);
    }
    case 'compose_generate_bulk': {
      const a = yield* decode(name, toolSchemas.compose_generate_bulk, input);
      const ref = yield* domain(() => GenerationRef.make(a.draft_id, a.request_id));
      return yield* service.generateBulk(ref, a.count);
    }
    case 'compose_poll_bulk': {
      const a = yield* decode(name, toolSchemas.compose_poll_bulk, input);
      const ref = yield* domain(() => GenerationRef.make(a.draft_id, a.request_id));
      return yield* service.pollBulk(ref, a.poll_cursor);
    }
    case 'compose_poll': {
      const a = yield* decode(name, toolSchemas.compose_poll, input);
      const ref = yield* domain(() => GenerationRef.make(a.draft_id, a.request_id));
      return yield* service.waitForGeneration(ref, a.wait_seconds);
    }
    case 'compose_result_chunk': {
      const a = yield* decode(name, toolSchemas.compose_result_chunk, input);
      const ref = yield* domain(() => GenerationRef.make(a.draft_id, a.request_id));
      return yield* service.resultChunk(ref, a.offset);
    }
    default: {
      const a = yield* decode(name, toolSchemas.compose_generate, input),
        ref = yield* domain(() => GenerationRef.make(a.draft_id, a.request_id));
      switch (name) {
        case 'compose_generate':
          return yield* service.generate(ref);
        case 'compose_result':
          return yield* service.result(ref);
        case 'compose_bulk_status':
          return yield* service.bulkStatus(ref);
        case 'compose_delete_bulk':
          return yield* service.deleteBulk(ref);
        case 'compose_delete_generation':
          return yield* service.deleteGeneration(ref);
      }
      return yield* Effect.fail(new UnknownToolError('Unknown tool'));
    }
  }
});

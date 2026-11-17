import { requireTool } from './guards.js';
import { GenerationRef } from '../../domain/identity.js';

/** Translates MCP wire names/arguments into typed application calls. */
export async function invokeTool(service, name, args = {}) {
  const generationRef = () => new GenerationRef(args.draft_id, args.request_id);
  const routes = {
    compose_open: () => service.status(args.draft_id),
    compose_status: () => service.status(),
    compose_create: () => service.create(),
    compose_generations: () => service.listGenerations(args.cursor),
    compose_delete_generation: () => service.deleteGeneration(generationRef()),
    compose_read: () => service.read(args.draft_id),
    compose_attach_image: () =>
      service.attachImage(args.draft_id, {
        role: args.role,
        file: args.file,
        reference_key: args.reference_key,
        purpose: args.purpose,
      }),
    compose_remove_reference: () =>
      service.removeReference(args.draft_id, args.reference_key),
    compose_update: () => service.update(args.draft_id, args),
    compose_history: () => service.history(args.draft_id, args.cursor),
    compose_edit: () =>
      service.edit(
        new GenerationRef(args.draft_id, args.source_request_id),
        args.instruction,
      ),
    compose_generate_bulk: () => service.generateBulk(generationRef(), args.count),
    compose_bulk_status: () => service.bulkStatus(generationRef()),
    compose_poll_bulk: () => service.pollBulk(generationRef(), args.poll_cursor),
    compose_delete_bulk: () => service.deleteBulk(generationRef()),
    compose_generate: () => service.generate(generationRef()),
    compose_poll: () => service.waitForGeneration(generationRef(), args.wait_seconds),
    compose_result: () => service.result(generationRef()),
    compose_result_chunk: () => service.resultChunk(generationRef(), args.offset),
  };
  return requireTool(routes, name)();
}

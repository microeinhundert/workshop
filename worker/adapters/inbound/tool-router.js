import { requireTool } from './guards.js';
import { GenerationRef } from '../../domain/identity.js';
import { encodeBase64 } from '../../shared/encoding.js';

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
      }),
    compose_update: () => service.update(args.draft_id, args),
    compose_history: () => service.history(args.draft_id, args.cursor),
    compose_edit: () =>
      service.edit(
        new GenerationRef(args.draft_id, args.source_request_id),
        args.instruction,
      ),
    compose_generate: () => service.generate(generationRef()),
    compose_poll: () => service.waitForGeneration(generationRef(), args.wait_seconds),
    compose_result: () => service.result(generationRef()),
    compose_result_chunk: () => service.resultChunk(generationRef(), args.offset),
  };
  return requireTool(routes, name)();
}

/** Binary and URL serialization belongs to the transport, not the use cases. */
export async function present(data, origin) {
  const output = { ...data };
  if ('connected' in output && output.drafts) {
    output.setup_url = origin + '/connect';
    output.gallery_url = origin + '/generations';
  }
  if (output.generations)
    output.generations = output.generations.map((item) => {
      const draftId = item.draft_id || output.draft_id;
      return {
        ...item,
        draft_id: draftId,
        ...(item.status === 'Ready'
          ? {
              view_url: `${origin}/results/${draftId}/${item.request_id}`,
              image_url: `${origin}/image/${draftId}/${item.request_id}`,
            }
          : {}),
      };
    });
  if (output.result)
    output.result = {
      ...output.result,
      view_url: origin + '/results/' + output.draft_id + '/' + output.id,
      download_url: origin + '/download/' + output.draft_id + '/' + output.id,
    };
  if (output.images) {
    output.images = Object.fromEntries(
      await Promise.all(
        Object.entries(output.images).map(async ([role, { asset, ...reference }]) => [
          role,
          { ...reference, data: encodeBase64(await asset.readBytes()) },
        ]),
      ),
    );
  }
  if (output.bytes) {
    output.data = encodeBase64(output.bytes);
    delete output.bytes;
  }
  return output;
}

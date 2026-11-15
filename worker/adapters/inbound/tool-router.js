import { GenerationRef } from '../../domain/identity.js';
import { decodeBase64, encodeBase64 } from '../../shared/encoding.js';

/** Translates MCP wire names/arguments into typed application calls. */
export async function invokeTool(service, name, args = {}) {
  const generationRef = () => new GenerationRef(args.draft_id, args.request_id);
  const routes = {
    compose_open: () => service.status(args.draft_id),
    compose_status: () => service.status(),
    compose_create: () => service.create(),
    compose_read: () => service.read(args.draft_id),
    compose_attach_image: () =>
      service.attachImage(args.draft_id, {
        role: args.role,
        file: args.file,
      }),
    compose_upload: () => {
      if (typeof args.data === 'string' && args.data.length > 12 * 1024 * 1024)
        throw Error('Image is too large');
      if (
        typeof args.data !== 'string' ||
        !args.data.length ||
        args.data.length % 4 !== 0 ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(args.data)
      )
        throw Error(
          'Expected raw base64 JPEG/PNG bytes. For a chat attachment, use compose_attach_image with its file input; paths, URLs and file IDs are not base64.',
        );
      return service.upload(args.draft_id, {
        role: args.role,
        mime: args.mime,
        data: decodeBase64(args.data),
      });
    },
    compose_update: () => service.update(args.draft_id, args),
    compose_history: () => service.history(args.draft_id, args.cursor),
    compose_edit: () =>
      service.edit(
        new GenerationRef(args.draft_id, args.source_request_id),
        args.instruction,
      ),
    compose_generate: () => service.generate(generationRef()),
    compose_poll: () => service.poll(generationRef()),
    compose_result: () => service.result(generationRef()),
    compose_result_chunk: () => service.resultChunk(generationRef(), args.offset),
  };
  if (!routes[name]) throw Error('Unknown tool');
  return routes[name]();
}

/** Binary and URL serialization belongs to the transport, not the use cases. */
export async function present(data, origin) {
  const output = { ...data };
  if ('connected' in output && output.drafts) output.setup_url = origin + '/connect';
  if (output.result)
    output.result = {
      ...output.result,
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

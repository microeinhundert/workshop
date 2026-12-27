import { NodeHttpClient } from '@effect/platform-node';
import { Layer } from 'effect';
import { HttpClient } from 'effect/http';

import { UploadClient } from '#src/shared/api/github-upload-client.ts';

/**
 * The client files are uploaded with: Node's own HTTP client, beside the `fetch` of every other request.
 */
export const UPLOAD_CLIENT = Layer.effect(UploadClient, HttpClient.HttpClient).pipe(Layer.provide(NodeHttpClient.layerNodeHttp));

import { NodeServices } from '@effect/platform-node';
import { Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';

import { UPLOAD_CLIENT } from '#src/app/github-upload-client-layer.ts';

/**
 * The platform a live service runs on: Node's services, `fetch` as the HTTP client and Node's own for uploads.
 */
export const LIVE_PLATFORM = Layer.mergeAll(NodeServices.layer, FetchHttpClient.layer, UPLOAD_CLIENT);

import { Layer } from 'effect';

import { studioRpcHandlers } from '#src/app/rpc/rpc-handlers.ts';
import { applicationLayer } from '#tests/helpers/application-fixture.ts';

/**
 * The Studio RPC handlers on the in-memory application, called as the fixture user.
 */
export const handlersLayer = studioRpcHandlers.pipe(Layer.provideMerge(applicationLayer));

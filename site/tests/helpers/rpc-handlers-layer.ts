import { Layer } from 'effect';

import { applicationLayer } from '#tests/helpers/application-fixture.ts';
import { studioRpcHandlers } from '@/app/rpc/rpc-handlers';

/**
 * The Studio RPC handlers on the in-memory application, called as the fixture user.
 */
export const handlersLayer = studioRpcHandlers.pipe(Layer.provideMerge(applicationLayer));

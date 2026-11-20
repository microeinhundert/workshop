import { Layer } from 'effect';

import { studioRpcHandlers } from '@/app/rpc/rpc-handlers';

import { applicationLayer } from './application-fixture.ts';

/**
 * The Studio RPC handlers on the in-memory application, called as the fixture user.
 */
export const handlersLayer = studioRpcHandlers.pipe(Layer.provideMerge(applicationLayer));

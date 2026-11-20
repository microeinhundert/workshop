import { createServer } from 'node:http';

import { NodeHttpServer } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { HttpRouter, HttpServer } from 'effect/http';

import { fakeBflRoutes } from '#src/bfl/fake-bfl-routes.ts';
import { fakeChatFilesRoutes } from '#src/chat/fake-chat-files-routes.ts';

/**
 * Where the stand-in listens: the loopback interface, on a port the operating system picks.
 */
const LOOPBACK = { host: '127.0.0.1', port: 0 };

/**
 * Everything the Worker reaches instead of the internet: the fake BFL and the fake chat attachments.
 */
const standInRoutes = Layer.mergeAll(fakeBflRoutes, fakeChatFilesRoutes);

/**
 * The stand-in served on a free loopback port for as long as the layer lives; `standInOrigin` reads where.
 */
export const standInServerLayer = HttpRouter.serve(standInRoutes, { disableListenLog: true, disableLogger: true }).pipe(Layer.provideMerge(NodeHttpServer.layer(createServer, LOOPBACK)));

/**
 * The origin the running stand-in answers at.
 */
export const standInOrigin = HttpServer.addressFormattedWith(Effect.succeed);

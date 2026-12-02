import { createServer } from 'node:http';

import { NodeHttpServer } from '@effect/platform-node';
import { Effect, Layer } from 'effect';
import { HttpRouter, HttpServer } from 'effect/http';

import { bflScriptRoutes } from '#src/features/bfl/lib/bfl-script-routes.ts';
import { BflScript } from '#src/features/bfl/lib/bfl-script.ts';
import { fakeBflRoutes } from '#src/features/bfl/lib/fake-bfl-routes.ts';
import { fakeChatFilesRoutes } from '#src/features/stand-in/lib/fake-chat-files-routes.ts';
import { fakeSnapshotProviderRoutes } from '#src/features/stand-in/lib/fake-snapshot-provider-routes.ts';

/**
 * Where the stand-in listens: the loopback interface, on a port the operating system picks.
 */
const LOOPBACK = {
  host: '127.0.0.1',
  port: 0,
};

/**
 * Everything the Worker reaches instead of the internet, the fake BFL, the fake chat attachments and the fake snapshot
 * providers, and the control
 * route the seeding scripts the fake BFL through.
 */
const standInRoutes = Layer.mergeAll(fakeBflRoutes, fakeChatFilesRoutes, fakeSnapshotProviderRoutes, bflScriptRoutes);

/**
 * The stand-in served on a free loopback port for as long as the layer lives; `standInOrigin` reads where, and
 * `BflScript` selects how its fake BFL behaves. The Node platform services it serves with stay inside the layer, so a
 * command it is provided to keeps the services of its caller, such as the `ChildProcessSpawner` a test replaces.
 */
export const standInServerLayer = HttpRouter.serve(standInRoutes, {
  disableListenLog: true,
  disableLogger: true,
}).pipe(Layer.provideMerge(BflScript.layer), Layer.provideMerge(NodeHttpServer.layerServer(createServer, LOOPBACK)), Layer.provide(NodeHttpServer.layerHttpServices));

/**
 * The origin the running stand-in answers at.
 */
export const standInOrigin = HttpServer.addressFormattedWith(Effect.succeed);

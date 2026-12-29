import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runTool } from '@microeinhundert/effect-kit';
import { BROWSER_CASE_TIMEOUT, scopedBrowser, scopedContext, scopedPage } from '@microeinhundert/test-kit/browsers';
import { Duration, Effect, Layer, MutableRef } from 'effect';
import { ChildProcess } from 'effect/process';

import { OutsideWorld, outsideWorldLayer } from '#tests/helpers/outside-world.ts';
import { askedBy, outsideOf } from '#tests/helpers/shown-storybook.ts';
import { StorybookAtWork, storybookAtWorkLayer } from '#tests/helpers/storybook-at-work.ts';

/**
 * How long the server is listened to once its window stands still. Nothing says that it
 * will ask for nothing more; what it asks for when a window opens, it asks for at once.
 */
const LISTENED = Duration.seconds(2);

/**
 * A program that asks another machine.
 */
const ASKING = ChildProcess.make('node', ['--eval', "fetch('https://elsewhere.example/')"], {
  extendEnv: true,
  forceKillAfter: PROCESS_GRACE,
  stdin: 'ignore',
});

// The live clock, so that the limits of the start and of the page waits run out.
layer(storybookAtWorkLayer.pipe(Layer.provideMerge(outsideWorldLayer), Layer.provideMerge(NodeServices.layer)), {
  excludeTestServices: true,
  timeout: BROWSER_CASE_TIMEOUT,
})('The network of a Storybook at work', (it) => {
  it.effect(
    'is this machine alone, from its start until its window has opened',
    () => {
      return Effect.gen(function* () {
        const { address } = yield* StorybookAtWork;
        const outsideWorld = yield* OutsideWorld;
        const browser = yield* scopedBrowser;
        const context = yield* scopedContext(browser, {});
        const ofWindow = yield* askedBy(context);

        yield* scopedPage(context, address);
        yield* Effect.sleep(LISTENED);

        const ofServer = yield* outsideWorld.requests;

        assert.isNotEmpty(MutableRef.get(ofWindow));
        assert.deepStrictEqual([...ofServer, ...outsideOf(ofWindow, address)], []);

        // The same listener hears a program that does ask another machine, so its silence means something.
        yield* runTool('node', ASKING, Duration.seconds(10));
        const heard = yield* outsideWorld.requests;

        assert.deepStrictEqual(heard, ['CONNECT elsewhere.example:443 HTTP/1.1']);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});

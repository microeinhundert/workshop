import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { arrivingNow, HOST_PROCESS, leavePermit, livingProcess } from '#tests/helpers/permit-files.ts';
import { runAlone } from '#tests/helpers/permit-requests.ts';

layer(NodeServices.layer)('A permit line with a file no request writes', (it) => {
  it.effect.each([
    {
      name: '0x0000000000001-1',
    },
    {
      name: '1e1-1',
    },
    {
      name: '-00000000000001-1',
    },
    {
      name: '0000000000000.1-1',
    },
  ])('is not held by a permit whose arrival, "$name", is not fifteen digits, and leaves it alone', ({ name }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      yield* leavePermit(folder, {
        holder: 'elsewhere',
        name,
        process: yield* livingProcess,
      });

      const run = yield* runAlone(folder);

      assert.deepStrictEqual(run, {
        left: [`${name}.permit`],
        ran: 'ran',
      });
    });
  });

  it.effect.each([
    {
      process: HOST_PROCESS,
    },
    {
      process: 0,
    },
    {
      process: -5,
    },
  ])('passes over and removes a permit whose record names the process $process, which no request runs in', ({ process }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const name = yield* arrivingNow;

      yield* leavePermit(folder, {
        holder: 'damaged',
        name,
        process,
      });

      const run = yield* runAlone(folder);

      assert.deepStrictEqual(run, {
        left: [],
        ran: 'ran',
      });
    });
  });
});

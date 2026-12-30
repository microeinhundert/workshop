import { assert, it } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { ByteSize, Effect } from 'effect';

import { HostCapacity } from '#src/shared/api/host-capacity.ts';

it.effect('knows the threads and the memory of the machine it runs on', () => {
  return Effect.gen(function* () {
    const { memory, threads } = yield* HostCapacity;

    assert.isAtLeast(threads, 1);
    assert.isTrue(ByteSize.isGreaterThan(memory, ByteSize.mebibytes(512)));
  }).pipe(provideBuilt(HostCapacity.layer));
});

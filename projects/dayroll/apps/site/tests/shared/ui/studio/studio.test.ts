import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { Message } from '#src/shared/ui/studio/studio-messages.ts';
import { Studio } from '#src/shared/ui/studio/studio.ts';

layer(TestHost.layer())((it) => {
  it.effect('keeps German notes and lock changes in the copied brief when clipboard access fails', () => {
    return Effect.gen(function* () {
      const root = yield* TestHost.mount(Studio, {
        language: 'de-DE',
      });

      root.send(
        Message.UpdatedNotes({
          notes: 'Blitz',
        }),
      );
      root.send(
        Message.SelectedMode({
          mode: 'Selbst bestimmen',
        }),
      );
      root.send(
        Message.ToggledLock({
          checked: false,
          name: 'Haare',
        }),
      );
      root.send(
        Message.ToggledLock({
          checked: true,
          name: 'Pose',
        }),
      );
      root.send(Message.RequestedCopy());
      yield* TestHost.settle;
      assert.include(root.text(), 'Selbst bestimmen');
      assert.include(root.text(), 'Identität, Pose');
      assert.include(root.text(), 'Blitz');
    });
  });

  it.effect('replaces the brief with a contact sheet and exposes follow-up choices', () => {
    return Effect.gen(function* () {
      const root = yield* TestHost.mount(Studio, {
        language: 'en',
      });

      assert.include(root.text(), 'Plan your next photo');
      root.send(
        Message.ReceivedSheet({
          sheet: {
            actions: ['Another moment'],
            caption: 'Summer',
            items: [{ action: 'Swap shirt', image: 'https://example.org/photo', link: 'https://example.org/item', name: 'Shirt' }],
            title: 'Travel',
          },
        }),
      );
      yield* TestHost.settle;
      assert.include(root.text(), 'Open original');
      assert.include(root.text(), 'Swap shirt');
      assert.include(root.text(), 'Another moment');
    });
  });
});

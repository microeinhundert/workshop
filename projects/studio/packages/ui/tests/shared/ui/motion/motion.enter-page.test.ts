// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Fiber, MutableRef } from 'effect';

import { type AnimatedNode, Motion, type PageNode } from '#src/shared/ui/motion/motion.ts';
import { type Played, recordingElement, type RecordingOptions } from '#tests/helpers/recording-element.ts';

/**
 * One motion a part of a page was asked to play, with the tag of that part.
 */
interface PlayedPart extends Played {
  readonly part: string;
}

/**
 * A page held by an element of a parsed document, whose main landmark holds `parts`, every part asked to play a
 * motion, with the motion, in the order asked, and every part whose motion was cancelled; its parts behave as
 * `options` say (`recordingElement`).
 */
const recordingPage = (options: RecordingOptions, parts: string) => {
  const parsed = new DOMParser().parseFromString(`<div><main>${parts}</main></div>`, 'text/html');
  const played = MutableRef.make<readonly PlayedPart[]>([]);
  const cancelled = MutableRef.make<readonly string[]>([]);

  const page: PageNode = {
    querySelectorAll: (selectors) => {
      return Array.map(Array.fromIterable(parsed.body.firstElementChild?.querySelectorAll(selectors) ?? []), (element): AnimatedNode => {
        const { node } = recordingElement(options);

        return {
          animate: (keyframes, timing) => {
            MutableRef.update(played, (all) => {
              return Array.append(all, {
                fill: timing.fill,
                keyframes,
                part: element.tagName,
              });
            });

            const animation = node.animate(keyframes, timing);

            return {
              cancel: () => {
                MutableRef.update(cancelled, (all) => {
                  return Array.append(all, element.tagName);
                });
                animation.cancel();
              },
              finished: animation.finished,
            };
          },
          ownerDocument: node.ownerDocument,
        };
      });
    },
  };

  return {
    cancelled,
    page,
    played,
  };
};

/**
 * The motion of a part rising into place: it fades in and lifts by 12px.
 */
const RISE: Played = {
  fill: 'auto',
  keyframes: {
    opacity: [0, 1],
    transform: ['translateY(12px)', 'none'],
  },
};

layer(TestHost.layer())('Motion of an entering page', (it) => {
  it.effect('lets every part of an entering page rise in together but its head, which stays in place', () => {
    return Effect.gen(function* () {
      const { page, played } = recordingPage(
        {
          isReduced: false,
        },
        '<header>Library</header><section>Images</section><footer>End</footer>',
      );

      yield* Motion.enterPage(page);

      assert.deepStrictEqual(MutableRef.get(played), [
        {
          ...RISE,
          part: 'SECTION',
        },
        {
          ...RISE,
          part: 'FOOTER',
        },
      ]);
    });
  });

  it.effect('cancels the entrance of every part once the entrance is interrupted', () => {
    return Effect.gen(function* () {
      const { cancelled, page } = recordingPage(
        {
          isEndless: true,
          isReduced: false,
        },
        '<header>Library</header><section>Images</section><footer>End</footer>',
      );

      const entering = yield* Effect.forkChild(Motion.enterPage(page), {
        startImmediately: true,
      });

      yield* Fiber.interrupt(entering);

      assert.deepStrictEqual(MutableRef.get(cancelled), ['SECTION', 'FOOTER']);
    });
  });

  it.effect('plays no entrance when the person asks to reduce motion', () => {
    return Effect.gen(function* () {
      const { page, played } = recordingPage(
        {
          isReduced: true,
        },
        '<header>Library</header><section>Images</section>',
      );

      yield* Motion.enterPage(page);

      assert.deepStrictEqual(MutableRef.get(played), []);
    });
  });
});

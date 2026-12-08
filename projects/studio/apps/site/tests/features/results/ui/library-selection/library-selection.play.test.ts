// @vitest-environment happy-dom

import { Command, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, describe, layer } from '@effect/vitest';
import { Array, Effect, Function, Layer, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ListImages } from '#src/features/generations/client/listing-queries.ts';
import { LibrarySelectionMessage } from '#src/features/results/ui/library-selection/library-selection-messages.ts';
import { DeleteImages } from '#src/features/results/ui/library-selection/library-selection.ts';
import { GENERATIONS_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { completed } from '#tests/helpers/application-scenarios.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * What the harness is told: a press of its button, and the selection's message the command answered with.
 */
const HarnessMessage = UiSchema.TaggedEnum({
  Answered: {
    answer: Schema.String,
  },
  ClickedDelete: {},
});

/**
 * The selection's message a command answered with, as the harness shows it: its tag and the images it names.
 */
const answered = Command.map((message: typeof LibrarySelectionMessage.Type) => {
  return HarnessMessage.Answered({
    answer: LibrarySelectionMessage.match(message, {
      ClickedDelete: Function.constant('clicked'),
      ClickedDone: Function.constant('clicked'),
      ClickedDownload: Function.constant('clicked'),
      CompletedDeleteImages: ({ deleted, failed }) => {
        return `deleted ${Array.join(deleted, ',')}, failed ${Array.join(failed, ',')}`;
      },
      CompletedDownloadImages: Function.constant('downloaded'),
      ConfirmedDelete: Function.constant('clicked'),
      KeptImages: Function.constant('clicked'),
    }),
  });
});

/**
 * The count of cards the listing holds, or `loading` before its first page.
 */
const countOf = <Failure>(result: AsyncResult.AsyncResult<typeof ListImages.success.Type, Failure>) => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant('loading'),
    onSome: (page) => {
      return `${page.generations.length} images`;
    },
  });
};

/**
 * A component that deletes the generations its props address, and one that is not stored, and shows how many images the
 * listing holds, which only an invalidation refetches.
 */
const DeletionHarness = Html.component({
  message: HarnessMessage,
  model: Schema.Struct({
    answer: Schema.String,
  }),
  name: 'DeletionHarness',
  props: GenerationRefSchema,
  queries: {
    images: {
      args: Function.constant({}),
      query: ListImages,
    },
  },
}).make({
  init: () => {
    return {
      answer: '',
    };
  },
  update: ($, message) => {
    return HarnessMessage.match(message, {
      Answered: ({ answer }) => {
        return {
          answer,
        };
      },
      ClickedDelete: () => {
        return $.run(
          DeleteImages.make({
            generations: [$.props, generationRef('draft', 'missing')],
          }).pipe(answered),
        );
      },
    });
  },
  view: (h, model) => {
    return h.div(h.p.attr('data-testid', 'images').children(countOf(h.queries.images)), h.output.children(model.answer), h.button.on('click', HarnessMessage.ClickedDelete()).children('Delete images'));
  },
});

describe('Library selection play', () => {
  layer(Layer.mergeAll(ListImages.layer, DeleteImages.layer).pipe(Layer.provideMerge(studioClientLayer), Layer.provideMerge(TestHost.layer())), {
    buildPerTest: true,
  })('deletion', (it) => {
    it.effect('deletes the images it can, names the one it could not, and refetches the images it invalidates', () => {
      return Effect.gen(function* () {
        const { ref } = yield* completed;
        const play = yield* HtmlPlay.make(DeletionHarness, ref);

        yield* play.expect(Locator.testId('images')).toHaveText('1 images');

        yield* play.click('Delete images');

        yield* play.expect(HtmlLocator.role('status')).toHaveText(`deleted ${ref.draftId}-${ref.requestId}, failed draft-missing`);
        yield* play.expect(Locator.testId('images')).toHaveText('0 images');
      });
    });

    it('invalidates the generations and queues its runs, patching nothing', () => {
      const command = DeleteImages.make({
        generations: [],
      });

      assert.deepStrictEqual(command.invalidates, [GENERATIONS_TAG]);
      assert.isTrue(command.mode === 'queue' && Array.isReadonlyArrayEmpty(command.optimistic));
    });
  });
});

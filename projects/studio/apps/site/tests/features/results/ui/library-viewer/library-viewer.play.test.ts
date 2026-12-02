import { Command, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, describe, layer } from '@effect/vitest';
import { Array, Effect, Function, Layer, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ListGroups, ListImages } from '#src/features/generations/client/listing-queries.ts';
import type { LibraryViewerMessage } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { DeleteGeneration, RepeatGeneration } from '#src/features/results/ui/library-viewer/library-viewer.ts';
import { GENERATIONS_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { decodeRef } from '#tests/helpers/addresses.ts';
import { completed } from '#tests/helpers/application-scenarios.ts';
import { settledRuns } from '#tests/helpers/settled-runs.ts';
import { fixtureClientLayer, studioClientLayer } from '#tests/helpers/studio-client-layer.ts';
import { StudioFixture } from '#tests/helpers/studio-fixture.ts';

/**
 * What the harness is told: a press of one of its buttons, and the viewer's message a command answered with.
 */
const HarnessMessage = UiSchema.TaggedEnum({
  Answered: {
    answer: Schema.String,
  },
  ClickedDelete: {},
  ClickedRepeat: {},
});

/**
 * The viewer's message a command answered with, as the harness shows it: its tag.
 */
const answered = Command.map((message: typeof LibraryViewerMessage.Type) => {
  return HarnessMessage.Answered({
    answer: message._tag,
  });
});

/**
 * The count of cards a listing query holds, or `loading` before its first page.
 */
const countOf = <Failure>(result: AsyncResult.AsyncResult<typeof ListImages.success.Type, Failure>, noun: string) => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant('loading'),
    onSome: (page) => {
      return `${page.generations.length} ${noun}`;
    },
  });
};

/**
 * A component that issues the viewer's generation commands for the generation its props address and shows how many
 * images and groups the listing queries hold, which only an invalidation refetches.
 */
const ViewerCommandHarness = Html.component({
  message: HarnessMessage,
  model: Schema.Struct({
    answer: Schema.String,
  }),
  name: 'ViewerCommandHarness',
  props: GenerationRefSchema,
  queries: {
    groups: {
      args: Function.constant({}),
      query: ListGroups,
    },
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
        return $.run(DeleteGeneration.make($.props).pipe(answered));
      },
      ClickedRepeat: () => {
        return $.run(
          RepeatGeneration.make({
            ...$.props,
            repeatRequestId: RequestIdSchema.make('repeat'),
          }).pipe(answered),
        );
      },
    });
  },
  view: (h, model) => {
    return h.div(
      h.p.attr('data-testid', 'images').children(countOf(h.queries.images, 'images')),
      h.p.attr('data-testid', 'groups').children(countOf(h.queries.groups, 'groups')),
      h.output.children(model.answer),
      h.button.on('click', HarnessMessage.ClickedDelete()).children('Delete image'),
      h.button.on('click', HarnessMessage.ClickedRepeat()).children('Repeat'),
    );
  },
});

/**
 * The image count the harness shows.
 */
const IMAGES = Locator.testId('images');

/**
 * The group count the harness shows.
 */
const GROUPS = Locator.testId('groups');

/**
 * The viewer's message the harness's last command answered with.
 */
const ANSWER = HtmlLocator.role('status');

describe('Library viewer play', () => {
  layer(Layer.mergeAll(ListGroups.layer, ListImages.layer, DeleteGeneration.layer, RepeatGeneration.layer).pipe(Layer.provideMerge(studioClientLayer), Layer.provideMerge(TestHost.layer())), {
    buildPerTest: true,
  })('commands', (it) => {
    it.effect('deletes a generation, answering with the viewer message, and refetches the images it invalidates', () => {
      return Effect.gen(function* () {
        const { ref } = yield* completed;
        const play = yield* HtmlPlay.make(ViewerCommandHarness, ref);
        yield* play.expect(IMAGES).toHaveText('1 images');

        yield* play.click('Delete image');

        yield* play.expect(ANSWER).toHaveText('SucceededDeleteGeneration');
        yield* play.expect(IMAGES).toHaveText('0 images');
      });
    });

    it('invalidates the generations and queues its runs, patching nothing', () => {
      const ref = {
        draftId: GenerationRefSchema.fields.draftId.make('draft'),
        requestId: RequestIdSchema.make('request'),
      };

      const issued = [
        DeleteGeneration.make(ref),
        RepeatGeneration.make({
          ...ref,
          repeatRequestId: RequestIdSchema.make('repeat'),
        }),
      ];

      assert.deepStrictEqual(
        Array.map(issued, (command) => {
          return command.invalidates;
        }),
        [[GENERATIONS_TAG], [GENERATIONS_TAG]],
      );
      assert.isTrue(
        Array.every(issued, (command) => {
          return command.mode === 'queue' && Array.isReadonlyArrayEmpty(command.optimistic);
        }),
      );
    });
  });

  /*
   * The repeat runs over the Worker's HTTP endpoint here, as it does in the browser, whose handler's image codecs can
   * outlast the few macrotasks `TestHost.settle` grants work outside the scheduler, so the test settles until the
   * command has answered (`settledRuns`) before it checks the answer.
   */
  layer(Layer.mergeAll(ListGroups.layer, ListImages.layer, DeleteGeneration.layer, RepeatGeneration.layer).pipe(Layer.provideMerge(fixtureClientLayer), Layer.provideMerge(TestHost.layer())), {
    buildPerTest: true,
  })('repeat', (it) => {
    it.effect('repeats a generation into a group, answering with the viewer message, and refetches the groups it invalidates', () => {
      return Effect.gen(function* () {
        const studioFixture = yield* StudioFixture;
        const generation = yield* studioFixture.completed;
        const address = yield* decodeRef(generation.ref);
        const play = yield* HtmlPlay.make(ViewerCommandHarness, address);
        yield* play.expect(GROUPS).toHaveText('0 groups');

        yield* play.click('Repeat');
        yield* settledRuns(play.root.pending);

        yield* play.expect(ANSWER).toHaveText('SucceededRepeatGeneration');
        yield* play.expect(GROUPS).toHaveText('1 groups');
      });
    });
  });
});

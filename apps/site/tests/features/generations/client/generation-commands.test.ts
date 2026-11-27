import { Command, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { AddToGroup, DeleteGeneration, DeleteGroup, RepeatGeneration } from '#src/features/generations/client/generation-commands.ts';
import { ListGroups, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { type CallFailure, callFailureMessage } from '#src/shared/model/call-failure.ts';
import { GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { GENERATIONS_TAG } from '#src/shared/rpc/client/query-tags.ts';
import { decodeRef } from '#tests/helpers/addresses.ts';
import { completed, requestedGroup } from '#tests/helpers/application-scenarios.ts';
import { settledRuns } from '#tests/helpers/settled-runs.ts';
import { fixtureClientLayer, studioClientLayer } from '#tests/helpers/studio-client-layer.ts';
import { StudioFixture } from '#tests/helpers/studio-fixture.ts';

/**
 * What the harness is told: a press of one of its buttons, and how the command it issued ended.
 */
const HarnessMessage = UiSchema.TaggedEnum({
  ClickedAdd: {},
  ClickedDelete: {},
  ClickedDeleteGroup: {},
  ClickedRepeat: {},
  Failed: {
    message: Schema.String,
  },
  Succeeded: {},
});

/**
 * How a generation command ended, as the harness shows it.
 */
const settled = Command.match({
  onFailure: (failure: CallFailure) => {
    return HarnessMessage.Failed({
      message: callFailureMessage(failure),
    });
  },
  onSuccess: () => {
    return HarnessMessage.Succeeded();
  },
});

/**
 * The count of cards a listing query holds, or `loading` before its first page.
 */
const countOf = <Failure>(result: AsyncResult.AsyncResult<typeof ListImages.success.Type, Failure>, noun: string) => {
  return Option.match(AsyncResult.value(result), {
    onNone: () => {
      return 'loading';
    },
    onSome: (page) => {
      return `${page.generations.length} ${noun}`;
    },
  });
};

/**
 * A component that issues the generation commands for the generation or group its props address and shows how many
 * images and groups the listing queries hold, which only an invalidation refetches.
 */
const GenerationHarness = Html.component({
  message: HarnessMessage,
  model: Schema.Struct({
    answer: Schema.String,
  }),
  name: 'GenerationHarness',
  props: GenerationRefSchema,
  queries: {
    groups: {
      args: () => {
        return {};
      },
      query: ListGroups,
    },
    images: {
      args: () => {
        return {};
      },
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
      ClickedAdd: () => {
        return $.run(
          AddToGroup.make({
            ...$.props,
            additionRequestId: RequestIdSchema.make('more'),
            count: 2,
          }).pipe(settled),
        );
      },
      ClickedDelete: () => {
        return $.run(DeleteGeneration.make($.props).pipe(settled));
      },
      ClickedDeleteGroup: () => {
        return $.run(DeleteGroup.make($.props).pipe(settled));
      },
      ClickedRepeat: () => {
        return $.run(
          RepeatGeneration.make({
            ...$.props,
            repeatRequestId: RequestIdSchema.make('repeat'),
          }).pipe(settled),
        );
      },
      Failed: ({ message: failure }) => {
        return {
          answer: failure,
        };
      },
      Succeeded: () => {
        return {
          answer: 'done',
        };
      },
    });
  },
  view: (h, model) => {
    return h.div(
      h.p.attr('data-testid', 'images').children(countOf(h.queries.images, 'images')),
      h.p.attr('data-testid', 'groups').children(countOf(h.queries.groups, 'groups')),
      h.output.children(model.answer),
      h.button.on('click', HarnessMessage.ClickedAdd()).children('Add'),
      h.button.on('click', HarnessMessage.ClickedDelete()).children('Delete image'),
      h.button.on('click', HarnessMessage.ClickedDeleteGroup()).children('Delete group'),
      h.button.on('click', HarnessMessage.ClickedRepeat()).children('Repeat'),
    );
  },
});

/**
 * The generation commands and the listing queries over the in-process Studio RPC client, on the test host.
 */
const harnessLayer = Layer.mergeAll(ListGroups.layer, ListImages.layer, AddToGroup.layer, DeleteGeneration.layer, DeleteGroup.layer, RepeatGeneration.layer).pipe(Layer.provideMerge(studioClientLayer), Layer.provideMerge(TestHost.layer()));

/**
 * The generation commands and the listing queries over the fixture Worker, on the test host.
 */
const httpHarnessLayer = Layer.mergeAll(ListGroups.layer, ListImages.layer, AddToGroup.layer, DeleteGeneration.layer, DeleteGroup.layer, RepeatGeneration.layer).pipe(Layer.provideMerge(fixtureClientLayer), Layer.provideMerge(TestHost.layer()));

/**
 * The image count the harness shows.
 */
const IMAGES = Locator.testId('images');

/**
 * The group count the harness shows.
 */
const GROUPS = Locator.testId('groups');

/**
 * How the harness's last command ended.
 */
const ANSWER = HtmlLocator.role('status');

layer(harnessLayer, {
  buildPerTest: true,
})('Generation commands', (it) => {
  it.effect('deletes a generation and refetches the images it invalidates', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;
      const play = yield* HtmlPlay.make(GenerationHarness, ref);
      yield* play.expect(IMAGES).toHaveText('1 images');

      yield* play.click('Delete image');

      yield* play.expect(ANSWER).toHaveText('done');
      yield* play.expect(IMAGES).toHaveText('0 images');
    });
  });

  it.effect('deletes a group and refetches the groups it invalidates', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(2);
      const play = yield* HtmlPlay.make(GenerationHarness, address);
      yield* play.expect(GROUPS).toHaveText('1 groups');

      yield* play.click('Delete group');

      yield* play.expect(ANSWER).toHaveText('done');
      yield* play.expect(GROUPS).toHaveText('0 groups');
    });
  });

  it('invalidates the generations and queues its runs, patching nothing', () => {
    const ref = {
      draftId: GenerationRefSchema.fields.draftId.make('draft'),
      requestId: RequestIdSchema.make('request'),
    };

    const issued = [
      DeleteGeneration.make(ref),
      DeleteGroup.make(ref),
      RepeatGeneration.make({
        ...ref,
        repeatRequestId: RequestIdSchema.make('repeat'),
      }),
      AddToGroup.make({
        ...ref,
        additionRequestId: RequestIdSchema.make('more'),
        count: 2,
      }),
    ];

    assert.deepStrictEqual(
      Array.map(issued, (command) => {
        return command.invalidates;
      }),
      Array.makeBy(4, () => {
        return [GENERATIONS_TAG];
      }),
    );
    assert.isTrue(
      Array.every(issued, (command) => {
        return command.mode === 'queue' && Array.isReadonlyArrayEmpty(command.optimistic);
      }),
    );
  });
});

/*
 * A submitting command runs over the Worker's HTTP endpoint here, as it does in the browser. Its handler re-encodes the
 * stored references with the image codecs, whose Promise-based work can outlast the few macrotasks `TestHost.settle`
 * grants work outside the scheduler, so each test settles until the command has answered (`settledRuns`) before it
 * checks the answer.
 */
layer(httpHarnessLayer, {
  buildPerTest: true,
})('Submitting generation commands', (it) => {
  it.effect('adds images to a group and refetches the images it invalidates', () => {
    return Effect.gen(function* () {
      const fixture = yield* StudioFixture;
      const { ref } = yield* fixture.prepared;

      const group = {
        draftId: ref.draftId,
        requestId: 'group-request',
      };

      yield* fixture.tool('compose_generate_group', {
        ...group,
        count: 1,
      });
      const address = yield* decodeRef(group);
      const play = yield* HtmlPlay.make(GenerationHarness, address);
      yield* play.expect(IMAGES).toHaveText('1 images');

      yield* play.click('Add');
      yield* settledRuns(play.root.pending);

      yield* play.expect(ANSWER).toHaveText('done');
      yield* play.expect(IMAGES).toHaveText('3 images');
    });
  });

  it.effect('repeats a generation into a group and refetches the groups it invalidates', () => {
    return Effect.gen(function* () {
      const fixture = yield* StudioFixture;
      const generation = yield* fixture.completed;
      const address = yield* decodeRef(generation.ref);
      const play = yield* HtmlPlay.make(GenerationHarness, address);
      yield* play.expect(GROUPS).toHaveText('0 groups');

      yield* play.click('Repeat');
      yield* settledRuns(play.root.pending);

      yield* play.expect(ANSWER).toHaveText('done');
      yield* play.expect(GROUPS).toHaveText('1 groups');
    });
  });
});

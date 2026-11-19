import { Effect, flow, Stream } from 'effect';

import { CompositionService, type Studio, type UserPorts } from '@/app/studio-service';
import { linkGallery, linkGroup, linkGroupDeletion, linkHistory, linkOverview, linkPoll, linkResultInfo, linkStoredResult, loadDraftImages } from '@/app/views/view-links';
import { Viewer } from '@/app/views/viewer';
import { domain } from '@/shared/lib/effects';
import type { StudioFailure } from '@/shared/model/errors';
import { type GenerationAddressSchema, type GenerationRef, requireGenerationAddress, requireGenerationRef } from '@/shared/model/identity';

/**
 * The generation or group an input addresses by `draft_id` and `request_id`.
 */
type GenerationAddress = typeof GenerationAddressSchema.Type;

/**
 * A Studio query or command and the view it answers with: its use case on the signed-in user's Studio, and how its
 * result is presented on the viewer's origin.
 */
export interface LinkedView<Input, Value, View> {
  readonly present: (value: Value, origin: string) => Effect.Effect<View, StudioFailure>;
  readonly run: (studio: Studio, input: Input) => Effect.Effect<Value, StudioFailure, UserPorts>;
}

/**
 * A view whose presentation only adds links on the viewer's origin, which needs no effect.
 */
interface LinkSpec<Input, Value, View> extends Pick<LinkedView<Input, Value, View>, 'run'> {
  readonly link: (value: Value, origin: string) => View;
}

/**
 * The view of a use case whose result needs no presentation.
 */
const plainView = <Input, Value>(run: LinkedView<Input, Value, Value>['run']): LinkedView<Input, Value, Value> => {
  return { present: Effect.succeed<Value>, run };
};

/**
 * The view of a use case whose result is presented by adding the links of the viewer's origin.
 */
const linkedView = <Input, Value, View>({ link, run }: LinkSpec<Input, Value, View>): LinkedView<Input, Value, View> => {
  return { present: flow(link, Effect.succeed), run };
};

/**
 * Validates the ids of the generation or group an input addresses.
 */
const refOf = (address: GenerationAddress) => {
  return domain(() => {
    return requireGenerationAddress(address);
  });
};

/**
 * Runs a use case on the generation that the input addresses by `draft_id` and `request_id`.
 */
const forGeneration = <Input extends GenerationAddress, Value>(action: (studio: Studio, ref: GenerationRef, input: Input) => Effect.Effect<Value, StudioFailure, UserPorts>) => {
  return Effect.fnUntraced(function* (studio: Studio, input: Input) {
    const ref = yield* refOf(input);

    return yield* action(studio, ref, input);
  });
};

/**
 * Prepares a fresh-version draft from the completed version the input names as its source.
 */
const edit = Effect.fnUntraced(function* (studio: Studio, input: { readonly draft_id: string; readonly instruction: string; readonly source_request_id: string }) {
  const ref = yield* domain(() => {
    return requireGenerationRef(input.draft_id, input.source_request_id);
  });

  return yield* studio.edit(ref, input.instruction);
});

/**
 * Every Studio query and command an inbound adapter answers, by facade operation, with the view it answers with.
 */
export const LINKED_VIEWS = {
  attachImage: plainView((studio, input: Parameters<Studio['attachImage']>[1] & { readonly draft_id: string }) => {
    return studio.attachImage(input.draft_id, input);
  }),
  connect: plainView((studio, input: { readonly key: string }) => {
    return studio.connect(input.key);
  }),
  create: plainView((studio) => {
    return studio.create();
  }),
  deleteGeneration: plainView(
    forGeneration((studio, ref) => {
      return studio.deleteGeneration(ref);
    }),
  ),
  deleteGroup: linkedView({
    link: linkGroupDeletion,
    run: forGeneration((studio, ref) => {
      return studio.deleteGroup(ref);
    }),
  }),
  disconnect: plainView((studio) => {
    return studio.disconnect();
  }),
  edit: plainView(edit),
  generate: plainView(
    forGeneration((studio, ref) => {
      return studio.generate(ref);
    }),
  ),
  groupStatus: linkedView({
    link: linkGroup,
    run: forGeneration((studio, ref) => {
      return studio.groupStatus(ref);
    }),
  }),
  history: linkedView({
    link: linkHistory,
    run: (studio, input: { readonly cursor?: string; readonly draft_id: string }) => {
      return studio.history(input.draft_id, input.cursor);
    },
  }),
  listGenerations: linkedView({
    link: linkGallery,
    run: (studio, input: { readonly cursor?: string }) => {
      return studio.listGenerations(input.cursor);
    },
  }),
  pollGroup: linkedView({
    link: linkGroup,
    run: forGeneration((studio, ref, input: GenerationAddress & { readonly poll_cursor?: number }) => {
      return studio.pollGroup(ref, input.poll_cursor);
    }),
  }),
  read: {
    present: loadDraftImages,
    run: (studio: Studio, input: { readonly draft_id: string }) => {
      return studio.read(input.draft_id);
    },
  },
  removeReference: plainView((studio, input: { readonly draft_id: string; readonly reference_key: string }) => {
    return studio.removeReference(input.draft_id, input.reference_key);
  }),
  result: linkedView({
    link: linkStoredResult,
    run: forGeneration((studio, ref) => {
      return studio.result(ref);
    }),
  }),
  resultChunk: plainView(
    forGeneration((studio, ref, input: GenerationAddress & { readonly offset: number }) => {
      return studio.resultChunk(ref, input.offset);
    }),
  ),
  resultInfo: linkedView({
    link: linkResultInfo,
    run: forGeneration((studio, ref) => {
      return studio.resultInfo(ref);
    }),
  }),
  status: linkedView({
    link: linkOverview,
    run: (studio, input: { readonly draft_id?: string }) => {
      return studio.status(input.draft_id);
    },
  }),
  submitGroup: linkedView({
    link: linkGroup,
    run: forGeneration((studio, ref, input: GenerationAddress & { readonly count: number }) => {
      return studio.submitGroup(ref, input.count);
    }),
  }),
  update: plainView((studio, input: Parameters<Studio['update']>[1] & { readonly draft_id: string }) => {
    return studio.update(input.draft_id, input);
  }),
  waitForGeneration: linkedView({
    link: linkPoll,
    run: forGeneration((studio, ref, input: GenerationAddress & { readonly wait_seconds?: number }) => {
      return studio.waitForGeneration(ref, input.wait_seconds);
    }),
  }),
};

/**
 * Answers a Studio query or command for the viewer: its use case runs on the viewer's Studio and its result is
 * presented on the viewer's origin. The program runs within `asViewer`, which opens the viewer's repositories.
 */
export const view = Effect.fnUntraced(function* <Input, Value, View>(linked: LinkedView<Input, Value, View>, input: Input) {
  const viewer = yield* Viewer;
  const studio = yield* CompositionService;
  const value = yield* linked.run(studio, input);

  return yield* linked.present(value, viewer.origin);
});

/**
 * Follows a group's progress for the viewer while its members generate, as the generations module streams it,
 * each state linked on the viewer's origin.
 */
export const followGroup = (address: GenerationAddress) => {
  return Stream.unwrap(
    Effect.gen(function* () {
      const ref = yield* refOf(address);
      const studio = yield* CompositionService;
      const viewer = yield* Viewer;

      return Stream.map(studio.groupProgress(ref), (group) => {
        return linkGroup(group, viewer.origin);
      });
    }),
  );
};

import { Effect, flow, type Schema, Stream } from 'effect';

import {
  AttachImageInputSchema,
  ComposeBulkStatus,
  ComposeCreate,
  ComposeDeleteBulk,
  ComposeDeleteGeneration,
  ComposeEdit,
  ComposeGenerate,
  ComposeGenerateBulk,
  ComposeGenerations,
  ComposeHistory,
  ComposeOpen,
  ComposePoll,
  ComposePollBulk,
  ComposeRead,
  ComposeRemoveReference,
  ComposeResult,
  ComposeResultChunk,
  ComposeUpdate,
} from '@/app/mcp/tool-definitions';
import { CompositionService, type Studio } from '@/app/studio-service';
import type { UserPorts } from '@/app/user-data';
import { loadDraftImages } from '@/app/views/draft-image-loading';
import { linkGallery, linkGroup, linkGroupDeletion, linkHistory, linkOverview, linkPoll, linkResultInfo, linkStoredResult } from '@/app/views/view-links';
import { Viewer } from '@/app/views/viewer';
import { domain } from '@/shared/lib/domain-effect';
import { ConnectionRequestSchema } from '@/shared/model/connection-request';
import type { StudioFailure } from '@/shared/model/errors';
import { type GenerationAddressSchema, type GenerationRef, requireGenerationAddress, requireGenerationRef } from '@/shared/model/identity';
import { Disconnect, ResultInfo } from '@/shared/rpc/studio-rpcs';

/**
 * The generation or group an input addresses by `draft_id` and `request_id`.
 */
type GenerationAddress = typeof GenerationAddressSchema.Type;

/**
 * A Studio query or command and the view it answers with: the schema of its input, as the contract it is called
 * through declares it, its use case on the signed-in user's Studio, and how its result is presented on the viewer's
 * origin.
 */
export interface LinkedView<Input, Value, View> {
  readonly input: Schema.Decoder<Input>;
  readonly present: (value: Value, origin: string) => Effect.Effect<View, StudioFailure>;
  readonly run: (studio: Studio, input: Input) => Effect.Effect<Value, StudioFailure, UserPorts>;
}

/**
 * A use case and the schema of its input.
 */
type ViewSpec<Input, Value> = Pick<LinkedView<Input, Value, Value>, 'input' | 'run'>;

/**
 * A view whose presentation only adds links on the viewer's origin, which needs no effect.
 */
interface LinkSpec<Input, Value, View> extends Pick<LinkedView<Input, Value, View>, 'input' | 'run'> {
  readonly link: (value: Value, origin: string) => View;
}

/**
 * The view of a use case whose result needs no presentation.
 */
const plainView = <Input, Value>(spec: ViewSpec<Input, Value>): LinkedView<Input, Value, Value> => {
  return { ...spec, present: Effect.succeed<Value> };
};

/**
 * The view of a use case whose result is presented by adding the links of the viewer's origin.
 */
const linkedView = <Input, Value, View>({ link, ...spec }: LinkSpec<Input, Value, View>): LinkedView<Input, Value, View> => {
  return { ...spec, present: flow(link, Effect.succeed) };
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
const edit = Effect.fnUntraced(function* (studio: Studio, input: typeof ComposeEdit.parametersSchema.Type) {
  const ref = yield* domain(() => {
    return requireGenerationRef(input.draft_id, input.source_request_id);
  });

  return yield* studio.edit(ref, input.instruction);
});

/**
 * Every Studio query and command an inbound adapter answers, by facade operation, with the view it answers with.
 * A view shared by an RPC and a tool decodes the input of one contract; the other contract's input must be assignable
 * to it.
 */
export const LINKED_VIEWS = {
  attachImage: plainView({
    input: AttachImageInputSchema,
    run: (studio, input) => {
      return studio.attachImage(input.draft_id, input);
    },
  }),
  connect: plainView({
    input: ConnectionRequestSchema,
    run: (studio, input) => {
      return studio.connect(input.key);
    },
  }),
  create: plainView({
    input: ComposeCreate.parametersSchema,
    run: (studio) => {
      return studio.create();
    },
  }),
  deleteGeneration: plainView({
    input: ComposeDeleteGeneration.parametersSchema,
    run: forGeneration((studio, ref) => {
      return studio.deleteGeneration(ref);
    }),
  }),
  deleteGroup: linkedView({
    input: ComposeDeleteBulk.parametersSchema,
    link: linkGroupDeletion,
    run: forGeneration((studio, ref) => {
      return studio.deleteGroup(ref);
    }),
  }),
  disconnect: plainView({
    input: Disconnect.payloadSchema,
    run: (studio) => {
      return studio.disconnect();
    },
  }),
  edit: plainView({ input: ComposeEdit.parametersSchema, run: edit }),
  generate: plainView({
    input: ComposeGenerate.parametersSchema,
    run: forGeneration((studio, ref) => {
      return studio.generate(ref);
    }),
  }),
  groupStatus: linkedView({
    input: ComposeBulkStatus.parametersSchema,
    link: linkGroup,
    run: forGeneration((studio, ref) => {
      return studio.groupStatus(ref);
    }),
  }),
  history: linkedView({
    input: ComposeHistory.parametersSchema,
    link: linkHistory,
    run: (studio, input) => {
      return studio.history(input.draft_id, input.cursor);
    },
  }),
  listGenerations: linkedView({
    input: ComposeGenerations.parametersSchema,
    link: linkGallery,
    run: (studio, input) => {
      return studio.listGenerations(input.cursor);
    },
  }),
  pollGroup: linkedView({
    input: ComposePollBulk.parametersSchema,
    link: linkGroup,
    run: forGeneration((studio, ref, input) => {
      return studio.pollGroup(ref, input.poll_cursor);
    }),
  }),
  read: {
    input: ComposeRead.parametersSchema,
    present: loadDraftImages,
    run: (studio: Studio, input: typeof ComposeRead.parametersSchema.Type) => {
      return studio.read(input.draft_id);
    },
  },
  removeReference: plainView({
    input: ComposeRemoveReference.parametersSchema,
    run: (studio, input) => {
      return studio.removeReference(input.draft_id, input.reference_key);
    },
  }),
  result: linkedView({
    input: ComposeResult.parametersSchema,
    link: linkStoredResult,
    run: forGeneration((studio, ref) => {
      return studio.result(ref);
    }),
  }),
  resultChunk: plainView({
    input: ComposeResultChunk.parametersSchema,
    run: forGeneration((studio, ref, input) => {
      return studio.resultChunk(ref, input.offset);
    }),
  }),
  resultInfo: linkedView({
    input: ResultInfo.payloadSchema,
    link: linkResultInfo,
    run: forGeneration((studio, ref) => {
      return studio.resultInfo(ref);
    }),
  }),
  status: linkedView({
    input: ComposeOpen.parametersSchema,
    link: linkOverview,
    run: (studio, input) => {
      return studio.status(input.draft_id);
    },
  }),
  submitGroup: linkedView({
    input: ComposeGenerateBulk.parametersSchema,
    link: linkGroup,
    run: forGeneration((studio, ref, input) => {
      return studio.submitGroup(ref, input.count);
    }),
  }),
  update: plainView({
    input: ComposeUpdate.parametersSchema,
    run: (studio, input) => {
      return studio.update(input.draft_id, input);
    },
  }),
  waitForGeneration: linkedView({
    input: ComposePoll.parametersSchema,
    link: linkPoll,
    run: forGeneration((studio, ref, input) => {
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

import { Effect, flow, type Schema } from 'effect';

import { type Studio, StudioService } from '#src/app/lib/studio-service.ts';
import type { UserPorts } from '#src/app/lib/user-data.ts';
import {
  ComposeCreate,
  ComposeDeleteGeneration,
  ComposeDeleteGroup,
  ComposeEdit,
  ComposeGenerate,
  ComposeGenerateGroup,
  ComposeGenerations,
  ComposeGroupStatus,
  ComposeHistory,
  ComposeOpen,
  ComposePoll,
  ComposePollGroup,
  ComposeRead,
  ComposeRemoveReference,
  ComposeRepeat,
  ComposeResult,
  ComposeResultChunk,
  ComposeStageCatalog,
  ComposeUpdate,
} from '#src/app/mcp/tool-definitions.ts';
import { loadDraftImages } from '#src/app/views/draft-image-loading.ts';
import type { StudioLinks } from '#src/app/views/studio-links.ts';
import { linkGallery, linkGroup, linkGroupDeletion, linkGroupSubmission, linkHistory, linkOverview, linkPoll, linkResultInfo, linkStoredResult } from '#src/app/views/view-links.ts';
import { viewerLinks } from '#src/app/views/viewer.ts';
import { ConnectionRequestSchema } from '#src/features/connections/model/connection-request.ts';
import { AttachmentRequestSchema } from '#src/features/drafts/model/attachment-request.ts';
import { STAGE_CATALOG } from '#src/features/drafts/model/stage-catalog.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';
import { AddToGroup, Disconnect, Favorite, ListFavorites, ResultInfo, Unfavorite } from '#src/shared/rpc/studio-rpcs.ts';

/**
 * A Studio query or command and the view it answers with: the schema of its input, as the contract it is called
 * through declares it, its use case on the signed-in user's Studio, and how its result is presented on the viewer's
 * origin.
 */
export interface LinkedView<Input, Value, View> {
  readonly input: Schema.Decoder<Input>;
  readonly present: (value: Value, links: StudioLinks) => Effect.Effect<View, StudioFailure>;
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
  readonly link: (value: Value, links: StudioLinks) => View;
}

/**
 * The view of a use case whose result needs no presentation.
 */
const plainView = <Input, Value>(spec: ViewSpec<Input, Value>): LinkedView<Input, Value, Value> => {
  return {
    ...spec,
    present: Effect.succeed<Value>,
  };
};

/**
 * The view of a use case whose result is presented by adding the links of the viewer's origin.
 */
const linkedView = <Input, Value, View>({ link, ...spec }: LinkSpec<Input, Value, View>): LinkedView<Input, Value, View> => {
  return {
    ...spec,
    present: flow(link, Effect.succeed),
  };
};

/**
 * Every Studio query and command an inbound adapter answers, by facade operation, with the view it answers with.
 * A view shared by an RPC and a tool decodes the input of one contract; the other contract's input must be assignable
 * to it.
 */
export const LINKED_VIEWS = {
  addToGroup: linkedView({
    input: AddToGroup.payloadSchema,
    link: linkGroupSubmission,
    run: (studio, input) => {
      return studio.addToGroup(input, {
        count: input.count,
        requestId: input.additionRequestId,
      });
    },
  }),
  attachImage: plainView({
    input: AttachmentRequestSchema,
    run: (studio, request) => {
      return studio.attachImage(request);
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
    run: (studio, ref) => {
      return studio.deleteGeneration(ref);
    },
  }),
  deleteGroup: linkedView({
    input: ComposeDeleteGroup.parametersSchema,
    link: linkGroupDeletion,
    run: (studio, ref) => {
      return studio.deleteGroup(ref);
    },
  }),
  disconnect: plainView({
    input: Disconnect.payloadSchema,
    run: (studio) => {
      return studio.disconnect();
    },
  }),
  edit: plainView({
    input: ComposeEdit.parametersSchema,
    run: (studio, source) => {
      return studio.edit(source, source.instruction);
    },
  }),
  favorite: plainView({
    input: Favorite.payloadSchema,
    run: (studio, ref) => {
      return studio.favorite(ref);
    },
  }),
  generate: plainView({
    input: ComposeGenerate.parametersSchema,
    run: (studio, ref) => {
      return studio.generate(ref);
    },
  }),
  groupStatus: linkedView({
    input: ComposeGroupStatus.parametersSchema,
    link: linkGroup,
    run: (studio, ref) => {
      return studio.groupStatus(ref);
    },
  }),
  history: linkedView({
    input: ComposeHistory.parametersSchema,
    link: linkHistory,
    run: (studio, input) => {
      return studio.history(input.draftId, input.cursor);
    },
  }),
  listFavorites: linkedView({
    input: ListFavorites.payloadSchema,
    link: linkGallery,
    run: (studio, input) => {
      return studio.listFavorites(input.cursor);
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
    input: ComposePollGroup.parametersSchema,
    link: linkGroup,
    run: (studio, input) => {
      return studio.pollGroup(input, input.pollCursor);
    },
  }),
  read: {
    input: ComposeRead.parametersSchema,
    present: loadDraftImages,
    run: (studio: Studio, input: typeof ComposeRead.parametersSchema.Type) => {
      return studio.read(input.draftId);
    },
  },
  removeReference: plainView({
    input: ComposeRemoveReference.parametersSchema,
    run: (studio, input) => {
      return studio.removeReference(input.draftId, input.referenceKey);
    },
  }),
  repeat: plainView({
    input: ComposeRepeat.parametersSchema,
    run: (studio, input) => {
      return studio.repeat(input, input.repeatRequestId);
    },
  }),
  result: linkedView({
    input: ComposeResult.parametersSchema,
    link: linkStoredResult,
    run: (studio, ref) => {
      return studio.result(ref);
    },
  }),
  resultChunk: plainView({
    input: ComposeResultChunk.parametersSchema,
    run: (studio, input) => {
      return studio.resultChunk(input, input.offset);
    },
  }),
  resultInfo: linkedView({
    input: ResultInfo.payloadSchema,
    link: linkResultInfo,
    run: (studio, ref) => {
      return studio.resultInfo(ref);
    },
  }),
  stageCatalog: plainView({
    input: ComposeStageCatalog.parametersSchema,
    run: () => {
      return Effect.succeed({
        stages: STAGE_CATALOG,
      });
    },
  }),
  status: linkedView({
    input: ComposeOpen.parametersSchema,
    link: linkOverview,
    run: (studio, focus) => {
      return studio.status(focus);
    },
  }),
  submitGroup: linkedView({
    input: ComposeGenerateGroup.parametersSchema,
    link: linkGroupSubmission,
    run: (studio, input) => {
      return studio.submitGroup(input, input.count);
    },
  }),
  unfavorite: plainView({
    input: Unfavorite.payloadSchema,
    run: (studio, ref) => {
      return studio.unfavorite(ref);
    },
  }),
  update: plainView({
    input: ComposeUpdate.parametersSchema,
    run: (studio, input) => {
      return studio.update(input.draftId, input);
    },
  }),
  waitForGeneration: linkedView({
    input: ComposePoll.parametersSchema,
    link: linkPoll,
    run: (studio, input) => {
      return studio.waitForGeneration(input, input.waitSeconds);
    },
  }),
};

/**
 * Answers a Studio query or command for the viewer: its use case runs on the viewer's Studio and its result is
 * presented on the viewer's origin. The program runs within `asViewer`, which opens the viewer's repositories.
 */
export const view = Effect.fnUntraced(function* <Input, Value, View>(linked: LinkedView<Input, Value, View>, input: Input) {
  const links = yield* viewerLinks;
  const studio = yield* StudioService;
  const value = yield* linked.run(studio, input);

  return yield* linked.present(value, links);
});

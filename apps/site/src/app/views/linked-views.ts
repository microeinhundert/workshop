import { Effect, Struct } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import {
  ComposeCreate,
  ComposeDeleteGeneration,
  ComposeDeleteGroup,
  ComposeDraftState,
  ComposeEdit,
  ComposeGenerate,
  ComposeGenerateGroup,
  ComposeGenerations,
  ComposeGroupStatus,
  ComposeHistory,
  ComposeInspectImage,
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
import { linkedView, plainView, presentedView } from '#src/app/views/linked-view.ts';
import { linkGroup, linkGroupDeletion, linkGroupSubmission, linkHistory, linkListing, linkOverview, linkPoll, linkResultInfo, linkStoredResult } from '#src/app/views/view-links.ts';
import { ConnectionRequestSchema } from '#src/features/connections/model/connection-request.ts';
import { AttachmentRequestSchema, WebAttachmentRequestSchema } from '#src/features/drafts/model/attachment-request.ts';
import { STAGE_CATALOG } from '#src/features/drafts/model/stage-catalog.ts';
import { AddToGroup, ConnectionStatus, Disconnect, Favorite, ListFavorites, ListGroups, ListImages, ResultInfo, Unfavorite } from '#src/shared/model/rpc/studio-rpcs.ts';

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
      return studio.addToGroup(input);
    },
  }),
  attachImage: plainView({
    input: AttachmentRequestSchema,
    run: (studio, request) => {
      return studio.attachImage(request);
    },
  }),
  attachWebImage: plainView({
    input: WebAttachmentRequestSchema,
    run: (studio, request) => {
      return studio.attachImage(request);
    },
  }),
  connect: plainView({
    input: ConnectionRequestSchema,
    run: (studio, input) => {
      return studio.connect(input);
    },
  }),
  connectionStatus: plainView({
    input: ConnectionStatus.payloadSchema,
    run: (studio) => {
      return Effect.map(studio.status(), Struct.pick(['connected']));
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
  draftState: plainView({
    input: ComposeDraftState.parametersSchema,
    run: (studio, input) => {
      return studio.draftState(input);
    },
  }),
  edit: plainView({
    input: ComposeEdit.parametersSchema,
    run: (studio, input) => {
      return studio.edit(input);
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
      return studio.history(input);
    },
  }),
  inspectImage: plainView({
    input: ComposeInspectImage.parametersSchema,
    run: (studio, input) => {
      return studio.inspectImage(input);
    },
  }),
  listFavorites: linkedView({
    input: ListFavorites.payloadSchema,
    link: linkListing,
    run: (studio, input) => {
      return studio.listFavorites(input);
    },
  }),
  listGenerations: linkedView({
    input: ComposeGenerations.parametersSchema,
    link: linkListing,
    run: (studio, input) => {
      return studio.listGenerations(input);
    },
  }),
  listGroups: linkedView({
    input: ListGroups.payloadSchema,
    link: linkListing,
    run: (studio, input) => {
      return studio.listGroups(input);
    },
  }),
  listImages: linkedView({
    input: ListImages.payloadSchema,
    link: linkListing,
    run: (studio, input) => {
      return studio.listImages(input);
    },
  }),
  pollGroup: linkedView({
    input: ComposePollGroup.parametersSchema,
    link: linkGroup,
    run: (studio, input) => {
      return studio.pollGroup(input);
    },
  }),
  read: presentedView({
    input: ComposeRead.parametersSchema,
    present: loadDraftImages,
    run: (studio: Studio, input: typeof ComposeRead.parametersSchema.Type) => {
      return studio.read(input);
    },
  }),
  removeReference: plainView({
    input: ComposeRemoveReference.parametersSchema,
    run: (studio, input) => {
      return studio.removeReference(input);
    },
  }),
  repeat: plainView({
    input: ComposeRepeat.parametersSchema,
    run: (studio, input) => {
      return studio.repeat(input);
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
      return studio.resultChunk(input);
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
      return studio.submitGroup(input);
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
      return studio.update(input);
    },
  }),
  waitForGeneration: linkedView({
    input: ComposePoll.parametersSchema,
    link: linkPoll,
    run: (studio, input) => {
      return studio.waitForGeneration(input);
    },
  }),
};

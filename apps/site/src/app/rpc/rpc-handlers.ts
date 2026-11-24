import { followGeneration, followGroup } from '#src/app/views/followed-views.ts';
import { LINKED_VIEWS } from '#src/app/views/linked-views.ts';
import { view } from '#src/app/views/view.ts';
import { asViewer, streamAsViewer } from '#src/app/views/viewer.ts';
import { StudioRpcs } from '#src/shared/rpc/studio-rpcs.ts';

/**
 * The Studio RPC handlers: each answers with the linked view of its query or command, run as the signed-in caller
 * the Worker provides as the `Viewer` and linked on the caller's origin.
 */
export const studioRpcHandlers = StudioRpcs.toLayer({
  AddToGroup: (addition) => {
    return asViewer(view(LINKED_VIEWS.addToGroup, addition));
  },
  Connect: (request) => {
    return asViewer(view(LINKED_VIEWS.connect, request));
  },
  DeleteGeneration: (address) => {
    return asViewer(view(LINKED_VIEWS.deleteGeneration, address));
  },
  DeleteGroup: (address) => {
    return asViewer(view(LINKED_VIEWS.deleteGroup, address));
  },
  Disconnect: (payload) => {
    return asViewer(view(LINKED_VIEWS.disconnect, payload));
  },
  Favorite: (address) => {
    return asViewer(view(LINKED_VIEWS.favorite, address));
  },
  GenerationProgress: (address) => {
    return streamAsViewer(followGeneration(address));
  },
  GroupProgress: (address) => {
    return streamAsViewer(followGroup(address));
  },
  GroupStatus: (address) => {
    return asViewer(view(LINKED_VIEWS.groupStatus, address));
  },
  ListFavorites: (position) => {
    return asViewer(view(LINKED_VIEWS.listFavorites, position));
  },
  ListGroups: (position) => {
    return asViewer(view(LINKED_VIEWS.listGroups, position));
  },
  ListImages: (position) => {
    return asViewer(view(LINKED_VIEWS.listImages, position));
  },
  Repeat: (request) => {
    return asViewer(view(LINKED_VIEWS.repeat, request));
  },
  ResultInfo: (address) => {
    return asViewer(view(LINKED_VIEWS.resultInfo, address));
  },
  Unfavorite: (address) => {
    return asViewer(view(LINKED_VIEWS.unfavorite, address));
  },
});

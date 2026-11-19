import { followGroup, LINKED_VIEWS, view } from '@/app/views/linked-views';
import { asViewer, streamAsViewer } from '@/app/views/viewer';
import { StudioRpcs } from '@/shared/rpc/studio-rpcs';

/**
 * The Studio RPC handlers: each answers with the linked view of its query or command, run as the signed-in caller
 * the Worker provides as the `Viewer` and linked on the caller's origin.
 */
export const studioRpcHandlers = StudioRpcs.toLayer({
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
  GroupProgress: (address) => {
    return streamAsViewer(followGroup(address));
  },
  GroupStatus: (address) => {
    return asViewer(view(LINKED_VIEWS.groupStatus, address));
  },
  ListGenerations: (position) => {
    return asViewer(view(LINKED_VIEWS.listGenerations, position));
  },
  ResultInfo: (address) => {
    return asViewer(view(LINKED_VIEWS.resultInfo, address));
  },
});

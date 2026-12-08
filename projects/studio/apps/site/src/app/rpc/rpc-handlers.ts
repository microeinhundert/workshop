import { followGeneration, followGroup } from '#src/app/views/followed-views.ts';
import { LINKED_VIEWS } from '#src/app/views/linked-views.ts';
import { SNAPSHOT_COLLECTION_VIEWS } from '#src/app/views/snapshot-collection-views.ts';
import { SNAPSHOT_VIEWS } from '#src/app/views/snapshot-views.ts';
import { view } from '#src/app/views/view.ts';
import { asViewer, streamAsViewer } from '#src/app/views/viewer.ts';
import { StudioRpcs } from '#src/shared/model/rpc/studio-rpcs.ts';

/**
 * The Studio RPC handlers: each answers with the linked view of its query or command, run as the signed-in caller
 * the Worker provides as the `Viewer` and linked on the caller's origin.
 */
export const studioRpcHandlers = StudioRpcs.toLayer({
  AddToGroup: (addition) => {
    return asViewer(view(LINKED_VIEWS.addToGroup, addition));
  },
  AddToSnapshotCollection: (input) => {
    return asViewer(view(SNAPSHOT_COLLECTION_VIEWS.addToSnapshotCollection, input));
  },
  AssessSnapshot: (input) => {
    return asViewer(view(SNAPSHOT_VIEWS.assessSnapshot, input));
  },
  Connect: (request) => {
    return asViewer(view(LINKED_VIEWS.connect, request));
  },
  ConnectionStatus: (payload) => {
    return asViewer(view(LINKED_VIEWS.connectionStatus, payload));
  },
  CreateSnapshotCollection: (input) => {
    return asViewer(view(SNAPSHOT_COLLECTION_VIEWS.createSnapshotCollection, input));
  },
  DeleteGeneration: (address) => {
    return asViewer(view(LINKED_VIEWS.deleteGeneration, address));
  },
  DeleteGroup: (address) => {
    return asViewer(view(LINKED_VIEWS.deleteGroup, address));
  },
  DeleteSnapshotCollection: (input) => {
    return asViewer(view(SNAPSHOT_COLLECTION_VIEWS.deleteSnapshotCollection, input));
  },
  Disconnect: (payload) => {
    return asViewer(view(LINKED_VIEWS.disconnect, payload));
  },
  EraseAllData: (payload) => {
    return asViewer(view(LINKED_VIEWS.eraseAll, payload));
  },
  Favorite: (address) => {
    return asViewer(view(LINKED_VIEWS.favorite, address));
  },
  FavoriteSnapshot: (input) => {
    return asViewer(view(SNAPSHOT_VIEWS.favoriteSnapshot, input));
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
  ListFavorites: (start) => {
    return asViewer(view(LINKED_VIEWS.listFavorites, start));
  },
  ListGroups: (start) => {
    return asViewer(view(LINKED_VIEWS.listGroups, start));
  },
  ListImages: (start) => {
    return asViewer(view(LINKED_VIEWS.listImages, start));
  },
  ListSnapshotCollectionMembers: (input) => {
    return asViewer(view(SNAPSHOT_COLLECTION_VIEWS.listSnapshotCollectionMembers, input));
  },
  ListSnapshotCollections: (payload) => {
    return asViewer(view(SNAPSHOT_COLLECTION_VIEWS.listSnapshotCollections, payload));
  },
  ListSnapshotFavorites: (payload) => {
    return asViewer(view(SNAPSHOT_VIEWS.listSnapshotFavorites, payload));
  },
  ListSnapshotMemberships: (payload) => {
    return asViewer(view(SNAPSHOT_COLLECTION_VIEWS.listSnapshotMemberships, payload));
  },
  ListSnapshotRejections: (payload) => {
    return asViewer(view(SNAPSHOT_VIEWS.listSnapshotRejections, payload));
  },
  RemoveFromSnapshotCollection: (input) => {
    return asViewer(view(SNAPSHOT_COLLECTION_VIEWS.removeFromSnapshotCollection, input));
  },
  RenameSnapshotCollection: (input) => {
    return asViewer(view(SNAPSHOT_COLLECTION_VIEWS.renameSnapshotCollection, input));
  },
  Repeat: (request) => {
    return asViewer(view(LINKED_VIEWS.repeat, request));
  },
  ResultInfo: (address) => {
    return asViewer(view(LINKED_VIEWS.resultInfo, address));
  },
  SaveSnapshotPreferences: (input) => {
    return asViewer(view(SNAPSHOT_VIEWS.saveSnapshotPreferences, input));
  },
  SearchSnapshots: (start) => {
    return asViewer(view(SNAPSHOT_VIEWS.searchSnapshots, start));
  },
  SetSnapshotRejection: (input) => {
    return asViewer(view(SNAPSHOT_VIEWS.setSnapshotRejection, input));
  },
  SnapshotDetail: (request) => {
    return asViewer(view(SNAPSHOT_VIEWS.snapshotDetail, request));
  },
  SnapshotPreferences: (payload) => {
    return asViewer(view(SNAPSHOT_VIEWS.snapshotPreferences, payload));
  },
  Unfavorite: (address) => {
    return asViewer(view(LINKED_VIEWS.unfavorite, address));
  },
  UnfavoriteSnapshot: (input) => {
    return asViewer(view(SNAPSHOT_VIEWS.unfavoriteSnapshot, input));
  },
});

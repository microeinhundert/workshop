import { plainView } from '#src/app/views/linked-view.ts';
import {
  AssessSnapshot,
  FavoriteSnapshot,
  ListSnapshotFavorites,
  ListSnapshotRejections,
  RejectSnapshot,
  SaveSnapshotPreferences,
  SearchSnapshots,
  SnapshotDetail,
  SnapshotPreferences,
  UndoSnapshotRejection,
  UnfavoriteSnapshot,
} from '#src/shared/model/rpc/studio-rpcs.ts';

/**
 * The Snapshot Finder's queries an inbound adapter answers, by facade operation, with the view it answers with: the
 * gallery's page of snapshots, one snapshot's detail, and what the person chose of the snapshots (favorites, ratings and
 * notes, rejections and search defaults), which link nowhere.
 */
export const SNAPSHOT_VIEWS = {
  assessSnapshot: plainView({
    input: AssessSnapshot.payloadSchema,
    run: (studio, input) => {
      return studio.assessSnapshot(input);
    },
  }),
  favoriteSnapshot: plainView({
    input: FavoriteSnapshot.payloadSchema,
    run: (studio, input) => {
      return studio.favoriteSnapshot(input.snapshot);
    },
  }),
  listSnapshotFavorites: plainView({
    input: ListSnapshotFavorites.payloadSchema,
    run: (studio) => {
      return studio.listFavoriteSnapshots();
    },
  }),
  listSnapshotRejections: plainView({
    input: ListSnapshotRejections.payloadSchema,
    run: (studio) => {
      return studio.listSnapshotRejections();
    },
  }),
  rejectSnapshot: plainView({
    input: RejectSnapshot.payloadSchema,
    run: (studio, input) => {
      return studio.rejectSnapshot(input.id);
    },
  }),
  saveSnapshotPreferences: plainView({
    input: SaveSnapshotPreferences.payloadSchema,
    run: (studio, input) => {
      return studio.saveSnapshotPreferences(input);
    },
  }),
  searchSnapshots: plainView({
    input: SearchSnapshots.payloadSchema,
    run: (studio, input) => {
      return studio.searchSnapshots(input);
    },
  }),
  snapshotDetail: plainView({
    input: SnapshotDetail.payloadSchema,
    run: (studio, input) => {
      return studio.snapshotDetail(input.id);
    },
  }),
  snapshotPreferences: plainView({
    input: SnapshotPreferences.payloadSchema,
    run: (studio) => {
      return studio.readSnapshotPreferences();
    },
  }),
  undoSnapshotRejection: plainView({
    input: UndoSnapshotRejection.payloadSchema,
    run: (studio, input) => {
      return studio.undoSnapshotRejection(input.id);
    },
  }),
  unfavoriteSnapshot: plainView({
    input: UnfavoriteSnapshot.payloadSchema,
    run: (studio, input) => {
      return studio.unfavoriteSnapshot(input.id);
    },
  }),
};

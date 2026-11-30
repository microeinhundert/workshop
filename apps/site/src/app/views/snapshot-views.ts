import { plainView } from '#src/app/views/linked-view.ts';
import { SearchSnapshots, SnapshotDetail } from '#src/shared/model/rpc/studio-rpcs.ts';

/**
 * The Snapshot Finder's queries an inbound adapter answers, by facade operation, with the view it answers with: the
 * gallery's page of snapshots and one snapshot's detail, which link nowhere.
 */
export const SNAPSHOT_VIEWS = {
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
};

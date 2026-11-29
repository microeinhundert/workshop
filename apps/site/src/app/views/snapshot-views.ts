import { plainView } from '#src/app/views/linked-view.ts';
import { SearchSnapshots } from '#src/shared/model/rpc/studio-rpcs.ts';

/**
 * The Snapshot Finder's queries an inbound adapter answers, by facade operation, with the view it answers with: the
 * gallery's page of snapshots, which links nowhere.
 */
export const SNAPSHOT_VIEWS = {
  searchSnapshots: plainView({
    input: SearchSnapshots.payloadSchema,
    run: (studio, input) => {
      return studio.searchSnapshots(input);
    },
  }),
};

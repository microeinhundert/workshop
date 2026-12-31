import { Array, type DateTime } from 'effect';
import type { ReactElement } from 'react';

import type { Session } from '#src/features/map/model/session.ts';
import type { WorkMap } from '#src/features/map/model/work-map.ts';
import { MapChart } from '#src/features/map/ui/map-chart.tsx';
import type { Collection } from '#src/shared/model/collection.ts';
import { Detail } from '#src/shared/ui/detail.tsx';
import { EmptyNotice } from '#src/shared/ui/empty-notice.tsx';
import { Section } from '#src/shared/ui/section.tsx';

/**
 * Props of {@link MapSection}: the planned work, and the sessions it is made of.
 */
interface MapSectionProps {
  readonly map: WorkMap;
  readonly now: DateTime.Zoned;
  readonly sessions: Collection<Session>;
}

/**
 * All planned work: who is at it, what follows on what, and where the owner comes in.
 */
export const MapSection = ({ map, now, sessions }: MapSectionProps): ReactElement => {
  return (
    <Section anchor="map" title="Map of the work">
      <Detail>Blue is at work now, yellow is where you come in. One session at a time can use the engine, so most of the work stands in one line.</Detail>
      {Array.isReadonlyArrayEmpty(map.streams) ? <EmptyNotice collection={sessions} text="I notify you when there is something new." title="No work is planned" /> : <MapChart map={map} now={now} />}
    </Section>
  );
};

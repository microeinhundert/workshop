import { FlowMap } from '@microeinhundert/flow-map';
import { Array, type DateTime, Option } from 'effect';
import { type ReactElement, useMemo } from 'react';

import { mapDescription } from '#src/features/map/model/map-description.ts';
import type { Session } from '#src/features/map/model/session.ts';
import type { WorkMap } from '#src/features/map/model/work-map.ts';
import type { Collection } from '#src/shared/model/collection.ts';
import { EmptyNotice } from '#src/shared/ui/empty-notice.tsx';
import { Section } from '#src/shared/ui/section.tsx';

import '#src/features/map/ui/map-section.css';

/**
 * How to read the map.
 */
const LEAD = 'Blue is at work now, yellow is where you come in. One session at a time can use the engine, so most of the work stands in one line.';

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
  const description = useMemo(() => {
    return mapDescription(map, now);
  }, [map, now]);

  return (
    <Section anchor="map" lead={Option.some(LEAD)} title="Map of the work">
      {Array.isReadonlyArrayEmpty(map.streams) ? (
        <EmptyNotice collection={sessions} text="I notify you when there is something new." title="No work is planned" />
      ) : (
        <div className="map-chart">
          <FlowMap description={description} />
        </div>
      )}
    </Section>
  );
};

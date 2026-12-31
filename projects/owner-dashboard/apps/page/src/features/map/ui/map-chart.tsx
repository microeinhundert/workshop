import { Array, type DateTime } from 'effect';
import { type ReactElement, useId } from 'react';

import { gateBlock } from '#src/features/map/model/connection.ts';
import type { MapRow, StreamOnMap, WorkMap } from '#src/features/map/model/work-map.ts';
import { GateBlock } from '#src/features/map/ui/gate-block.tsx';
import { SessionBlock } from '#src/features/map/ui/session-block.tsx';
import { StreamSummary } from '#src/features/map/ui/stream-summary.tsx';
import { useConnectionPaths } from '#src/features/map/ui/use-connection-paths.ts';

import '#src/features/map/ui/map-chart.css';

/**
 * Props of {@link MapChart}.
 */
interface MapChartProps {
  readonly map: WorkMap;
  readonly now: DateTime.Zoned;
}

/**
 * Sessions one under another, each with what waits for the owner behind it.
 */
const MapRows = ({ now, rows }: { readonly now: DateTime.Zoned; readonly rows: readonly MapRow[] }) => {
  return Array.map(rows, ({ followers, gates, session }) => {
    return (
      <div className="map-row" key={session.id}>
        <SessionBlock followers={followers} now={now} session={session} />
        {Array.isReadonlyArrayNonEmpty(gates) && (
          <div className="map-gates">
            {Array.map(gates, (gate) => {
              return <GateBlock gate={gate} key={gateBlock(gate)} now={now} />;
            })}
          </div>
        )}
      </div>
    );
  });
};

/**
 * A stream: what it is for with the sessions beside its line, and the line.
 */
const MapStream = ({ now, onMap: { beside, main, stream } }: { readonly now: DateTime.Zoned; readonly onMap: StreamOnMap }) => {
  return (
    <div className="map-stream">
      <div className="map-side">
        <StreamSummary stream={stream} />
        <MapRows now={now} rows={beside} />
      </div>
      <div className="map-main">
        <MapRows now={now} rows={main} />
      </div>
    </div>
  );
};

/**
 * All planned work, stream by stream, with lines for what follows on what.
 */
export const MapChart = ({ map: { connections, streams }, now }: MapChartProps): ReactElement => {
  const { chart, drawn } = useConnectionPaths(connections);
  const tip = useId();

  return (
    <div className="map-chart" ref={chart}>
      <svg aria-hidden="true" className="map-connections">
        <defs>
          <marker id={tip} markerHeight="8" markerUnits="userSpaceOnUse" markerWidth="8" orient="auto" refX="6" refY="4" viewBox="0 0 8 8">
            <path d="M1 0.8L7 4L1 7.2Z" />
          </marker>
        </defs>
        {Array.map(drawn, ({ from, path, to }) => {
          return <path className="map-connection" d={path} key={`${from}, ${to}`} markerEnd={`url(#${tip})`} />;
        })}
      </svg>
      {Array.map(streams, (onMap) => {
        return <MapStream key={onMap.stream.id} now={now} onMap={onMap} />;
      })}
    </div>
  );
};

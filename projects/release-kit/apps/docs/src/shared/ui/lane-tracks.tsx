import { Array } from 'effect';
import type { ReactElement } from 'react';

import { LANE_TRACKS, type LaneTrack } from '#src/shared/model/lane-tracks.ts';

/**
 * Props of {@link Track}: the lane it draws, and its place among the lanes.
 */
interface TrackProps {
  readonly index: number;
  readonly track: LaneTrack;
}

/**
 * One lane: a dashed track with its name, and its releases twice over in one long line of version tags drifting along
 * it by one length, so the loop has no seam, each lane at its own pace.
 */
const Track = ({ index, track }: TrackProps): ReactElement => {
  const line = Array.appendAll(track.releases, track.releases);

  return (
    <div className="relative flex items-center gap-6 border-y border-dashed border-fd-primary/20 py-3">
      <span className="w-20 shrink-0 ps-4 text-[0.55em] tracking-[0.2em] text-fd-primary/60 uppercase">{track.lane}</span>
      <div className="overflow-hidden">
        <div
          className="lane-track flex w-max gap-[1.2em]"
          style={{
            animationDelay: `${index * -7}s`,
            animationDuration: `${55 + index * 15}s`,
          }}
        >
          {Array.map(line, (release, position) => {
            return (
              <span className="rounded-full border border-fd-primary/25 px-[0.6em] py-[0.15em]" key={`${release} ${position}`}>
                {release}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/**
 * The landing page's backdrop: the lanes of a Project as dashed tracks over faint ruled lines, release versions
 * drifting slowly along each, fading out towards the words in front and the edges of the opening. It is decoration: the
 * page hides it from assistive technology.
 */
export const LaneTracks = (): ReactElement => {
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-[0.9em] overflow-hidden font-mono text-[clamp(1.25rem,2.6vw,2rem)] leading-none whitespace-nowrap text-fd-muted-foreground/30 [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,rgb(0_0_0/0.15)_15%,rgb(0_0_0/0.5)_35%,black_55%,black_70%,rgb(0_0_0/0.4)_88%,transparent),linear-gradient(to_bottom,transparent,black_25%,black_75%,transparent)]">
      <div className="lane-lines absolute inset-0" />
      {Array.map(LANE_TRACKS, (track, index) => {
        return <Track index={index} key={track.lane} track={track} />;
      })}
    </div>
  );
};

/**
 * One lane of the landing page's backdrop: its name and the releases that pass along it.
 */
export interface LaneTrack {
  readonly lane: string;
  readonly releases: readonly string[];
}

/**
 * The lanes of the landing page's backdrop, each with the releases of a Project that pass along it: the stable lane,
 * the staging lane a release is promoted from, and the lane of a prerelease train.
 */
export const LANE_TRACKS: readonly LaneTrack[] = [
  {
    lane: 'next',
    releases: ['2.0.0-next.0', '2.0.0-next.1', '2.0.0-next.2', '2.0.0-next.3', '2.0.0-next.4'],
  },
  {
    lane: 'staging',
    releases: ['1.3.0', '1.3.1', '1.4.0', '1.4.1', '1.5.0', '1.5.1'],
  },
  {
    lane: 'prod',
    releases: ['1.2.0', '1.3.0', '1.3.1', '1.4.0', '1.4.1', '1.5.0'],
  },
];

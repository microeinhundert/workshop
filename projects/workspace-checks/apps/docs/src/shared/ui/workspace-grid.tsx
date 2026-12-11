import { Array } from 'effect';
import type { ReactElement } from 'react';

/**
 * The workspaces the landing page's backdrop draws, by package name, each with whether it passes its Checks.
 */
const WORKSPACES: readonly (readonly [string, boolean])[] = [
  ['@acme/ui', true],
  ['@acme/effect-kit', true],
  ['@acme/billing-api', true],
  ['@acme/lint', false],
  ['@acme/billing', true],
  ['@acme/docs', true],
  ['@acme/search-web', true],
  ['@acme/config', true],
  ['@acme/search', true],
  ['@acme/billing-web', true],
  ['@acme/tokens', true],
  ['@acme/search-worker', true],
];

/**
 * The size of one tile of the grid and the gap between tiles, in the units of the drawing.
 */
const TILE = {
  gap: 16,
  height: 44,
  width: 230,
};

/**
 * How many tiles a row of the grid holds.
 */
const COLUMNS = 3;

/**
 * Props of {@link Tile}: its place in the grid, the workspace's name and whether it passes its Checks.
 */
interface TileProps {
  readonly index: number;
  readonly name: string;
  readonly passes: boolean;
}

/**
 * One tile: a workspace with a check mark, or, for the one that fails, a dashed border and a cross.
 */
const Tile = ({ index, name, passes }: TileProps): ReactElement => {
  const x = (index % COLUMNS) * (TILE.width + TILE.gap);
  const y = Math.floor(index / COLUMNS) * (TILE.height + TILE.gap);

  return (
    <g className={passes ? 'text-fd-primary/25' : 'text-fd-primary/60'}>
      <rect fill="none" height={TILE.height} rx="8" stroke="currentColor" strokeDasharray={passes ? undefined : '6 5'} strokeWidth="1.5" width={TILE.width} x={x} y={y} />
      <text fill="currentColor" fontFamily="ui-monospace, monospace" fontSize="17" x={x + 14} y={y + 28}>
        {passes ? '✓' : '✗'} {name}
      </text>
    </g>
  );
};

/**
 * The landing page's backdrop: a monorepo's workspaces as a grid of tiles, each checked but one, fading out towards
 * the words in front and the edges of the opening. It is decoration, drawn as one picture: the page hides it from
 * assistive technology.
 */
export const WorkspaceGrid = (): ReactElement => {
  const rows = Math.ceil(WORKSPACES.length / COLUMNS);
  const width = COLUMNS * TILE.width + (COLUMNS - 1) * TILE.gap;
  const height = rows * TILE.height + (rows - 1) * TILE.gap;

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden p-6 [mask-image:linear-gradient(to_right,transparent,black_30%,black_75%,transparent),linear-gradient(to_bottom,transparent,black_25%,black_75%,transparent)] [mask-composite:intersect]">
      <svg aria-hidden="true" className="h-auto w-full max-w-3xl" focusable="false" viewBox={`-2 -2 ${width + 4} ${height + 4}`}>
        {Array.map(WORKSPACES, ([name, passes], index) => {
          return <Tile index={index} key={name} name={name} passes={passes} />;
        })}
      </svg>
    </div>
  );
};

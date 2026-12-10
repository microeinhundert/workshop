import { Array } from 'effect';
import type { ReactElement } from 'react';

import { RAILS } from '#src/shared/model/policy-rails.ts';

/**
 * Props of {@link Rail}: the names it carries, and its place among the rails.
 */
interface RailProps {
  readonly index: number;
  readonly names: readonly string[];
}

/**
 * One rail: its names twice over in one long line, sliding by one length so the loop has no seam, every other rail the
 * other way, each from its own offset. One name of each rail, at a different place on each, is set in the accent.
 */
const Rail = ({ index, names }: RailProps): ReactElement => {
  const line = Array.appendAll(names, names);

  return (
    <div
      className="policy-rail flex w-max"
      style={{
        animationDelay: `${index * -11}s`,
        animationDirection: index % 2 === 0 ? 'normal' : 'reverse',
        animationDuration: `${70 + index * 12}s`,
      }}
    >
      {Array.map(line, (name, position) => {
        return (
          <span className={position % Array.length(names) === (index * 2 + 1) % Array.length(names) ? 'pe-[0.6em] text-fd-primary' : 'pe-[0.6em]'} key={`${name} ${position}`}>
            {name}
          </span>
        );
      })}
    </div>
  );
};

/**
 * The homepage's backdrop: the names of every built-in Policy set large on five rails that slide slowly, in turn one
 * way and the other, fading out softly towards the words in front, the edges of the hero and its top and bottom. It is
 * decoration: the page hides it from assistive technology.
 */
export const PolicyRails = (): ReactElement => {
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-[0.3em] overflow-hidden font-mono text-[clamp(1.75rem,4vw,3.25rem)] leading-none font-medium tracking-[-0.04em] whitespace-nowrap text-fd-muted-foreground/25 [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,rgb(0_0_0/0.08)_12%,rgb(0_0_0/0.35)_26%,rgb(0_0_0/0.75)_40%,black_52%,black_62%,rgb(0_0_0/0.6)_78%,rgb(0_0_0/0.2)_90%,transparent),linear-gradient(to_bottom,transparent,black_30%,black_70%,transparent)]">
      {Array.map(RAILS, (names, index) => {
        return <Rail index={index} key={Array.join(names, ' ')} names={names} />;
      })}
    </div>
  );
};

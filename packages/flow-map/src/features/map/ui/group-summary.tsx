import { Array, Option } from 'effect';
import type { ReactElement } from 'react';

import type { MapGroup, MapProgress, MapStep } from '#src/features/map/model/flow-map-description.ts';
import { keyed } from '#src/shared/model/keyed.ts';
import { Detail } from '#src/shared/ui/detail.tsx';
import { Folded } from '#src/shared/ui/folded.tsx';
import { TextLink } from '#src/shared/ui/text-link.tsx';

import '#src/features/map/ui/group-summary.css';

/**
 * Props of {@link GroupSummary}.
 */
interface GroupSummaryProps {
  readonly group: Pick<MapGroup, 'progress' | 'text' | 'title'>;
}

/**
 * What tells a step from the others.
 */
const stepWords = ({ title }: MapStep) => {
  return title;
};

/**
 * How far a group is: in words, and as a bar with one piece for each step.
 */
const ProgressBar = ({ progress: { steps, summary } }: { readonly progress: MapProgress }) => {
  return (
    <>
      <p className="group-count">{summary}</p>
      <div aria-hidden="true" className="group-bar">
        {Array.map(keyed(steps, stepWords), ({ item, key }) => {
          return <span className="group-bar-piece" data-progress={item.progress} key={key} />;
        })}
      </div>
    </>
  );
};

/**
 * The steps of a group, each with its state in words, at a press.
 */
const Steps = ({ progress: { label, steps } }: { readonly progress: MapProgress }) => {
  return (
    <Folded label={label}>
      <ul className="group-steps">
        {Array.map(keyed(steps, stepWords), ({ item: { link, status, title }, key }) => {
          return (
            <li key={key}>
              {status}: {Option.isSome(link) ? <TextLink url={link.value.url}>{title}</TextLink> : title}
            </li>
          );
        })}
      </ul>
    </Folded>
  );
};

/**
 * What a group is for and how far it is.
 */
export const GroupSummary = ({ group: { progress, text, title } }: GroupSummaryProps): ReactElement => {
  return (
    <div className="group-summary">
      <h3 className="group-name">{title}</h3>
      {Option.isSome(progress) && <ProgressBar progress={progress.value} />}
      {Option.isSome(text) && <Detail>{text.value}</Detail>}
      {Option.isSome(progress) && <Steps progress={progress.value} />}
    </div>
  );
};

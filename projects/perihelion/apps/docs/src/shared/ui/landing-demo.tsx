import { Array } from 'effect';
import { type ReactElement, useState } from 'react';

import { CAPTURES } from '#src/shared/model/captures.ts';
import { compactJson } from '#src/shared/model/compact-json.ts';
import { type DemoStop, LANDING_DEMO } from '#src/shared/model/landing-demo.ts';

/**
 * Props of {@link DemoButton}: the title of the stop it shows, whether that is the one shown, and what a press does.
 */
interface DemoButtonProps {
  readonly isShown: boolean;
  readonly onShow: () => void;
  readonly title: string;
}

/**
 * The button of one stop, with a bar in the accent over the one shown.
 */
const DemoButton = ({ isShown, onShow, title }: DemoButtonProps): ReactElement => {
  return (
    <li className="min-w-0">
      <button
        aria-pressed={isShown}
        className={`w-full border-t-2 pt-3 pb-2 text-start text-sm font-medium outline-fd-ring transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 ${isShown ? 'border-fd-primary text-fd-foreground' : 'border-fd-border text-fd-muted-foreground hover:border-fd-muted-foreground hover:text-fd-foreground'}`}
        onClick={onShow}
        type="button"
      >
        {title}
      </button>
    </li>
  );
};

/**
 * Props of the parts of the demo that change with the stop: the place of the stop shown.
 */
interface ShownProps {
  readonly shown: number;
}

/**
 * The pictures of every stop on top of each other, the one shown faded in, so a change moves nothing on the page.
 */
const DemoPictures = ({ shown }: ShownProps): ReactElement => {
  return (
    <div className="relative aspect-video bg-black">
      {Array.map(LANDING_DEMO, ({ capture }, index) => {
        const { alt, source } = CAPTURES[capture];
        const isShown = index === shown;

        return (
          <img
            alt={isShown ? alt : ''}
            className={`absolute inset-0 size-full object-cover transition-opacity duration-700 ease-out motion-reduce:transition-none ${isShown ? 'opacity-100' : 'opacity-0'}`}
            decoding="async"
            height={720}
            key={capture}
            loading="lazy"
            src={source}
            width={1280}
          />
        );
      })}
    </div>
  );
};

/**
 * Props of {@link DemoRequests}: the stop, and whether it is the one shown.
 */
interface DemoRequestsProps {
  readonly isShown: boolean;
  readonly stop: DemoStop;
}

/**
 * What one stop does and the requests that do it, each a function's name and its command. A stop that is not shown
 * keeps its room, so the panel is as tall as the longest and stays so.
 */
const DemoRequests = ({ isShown, stop }: DemoRequestsProps): ReactElement => {
  return (
    <div className={`col-start-1 row-start-1 grid min-w-0 content-start gap-3 transition-opacity lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8 duration-500 ease-out motion-reduce:transition-none ${isShown ? 'opacity-100' : 'opacity-0'}`} inert={!isShown}>
      <p className="text-sm text-pretty text-fd-muted-foreground">{stop.says}</p>
      <div aria-label={`Requests: ${stop.title}`} className="flex flex-col gap-1 overflow-x-auto font-mono text-[0.8125rem] leading-relaxed whitespace-pre text-fd-foreground" role="group" tabIndex={0}>
        {Array.map(stop.requests, ({ functionName, parameters }) => {
          return (
            <code key={functionName}>
              <span className="font-medium text-fd-primary">{functionName}</span> {compactJson(parameters.Command)}
            </code>
          );
        })}
      </div>
    </div>
  );
};

/**
 * The demo: a few things a reader can do to the stage, each with the picture it rendered and the requests that do it.
 */
export const LandingDemo = (): ReactElement => {
  const [shown, setShown] = useState(0);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ul className="grid grid-cols-2 gap-x-5 md:grid-cols-4">
        {Array.map(LANDING_DEMO, ({ title }, index) => {
          return (
            <DemoButton
              isShown={index === shown}
              key={title}
              onShow={() => {
                setShown(index);
              }}
              title={title}
            />
          );
        })}
      </ul>
      <div className="overflow-hidden rounded-xl border bg-fd-card">
        <DemoPictures shown={shown} />
        <div className="grid border-t p-4 sm:p-5">
          {Array.map(LANDING_DEMO, (stop, index) => {
            return <DemoRequests isShown={index === shown} key={stop.title} stop={stop} />;
          })}
        </div>
      </div>
    </div>
  );
};

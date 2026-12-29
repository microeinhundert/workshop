import { Array } from 'effect';
import { Tabs, TabsContent, TabsList, TabsTrigger } from 'fumadocs-ui/components/tabs';
import type { ReactElement } from 'react';

import { CAPTURES } from '#src/shared/model/captures.ts';
import { compactJson } from '#src/shared/model/compact-json.ts';
import { type DemoStop, LANDING_DEMO } from '#src/shared/model/landing-demo.ts';

/**
 * Props of the parts of one stop of the demo.
 */
interface StopProps {
  readonly stop: DemoStop;
}

/**
 * The tab of one stop, with a rule over it, in the accent for the one selected. The ring of
 * the keyboard's focus marks the title, clear of that rule. The state is written as fumadocs
 * writes it (`data-[active]`), since only then do these classes take the place of its own.
 */
const DemoTab = ({ stop }: StopProps): ReactElement => {
  return (
    <TabsTrigger className="border-t-2 border-b-0 border-fd-border px-0 pt-3 pb-2 text-start duration-300 hover:border-fd-muted-foreground hover:text-fd-foreground data-[active]:border-fd-primary data-[active]:text-fd-foreground" value={stop.capture}>
      <span className="-mx-1.5 rounded-md px-1.5" data-focus-part="">
        {stop.title}
      </span>
    </TabsTrigger>
  );
};

/**
 * What one stop does and the requests that do it, each a function's name over its command.
 */
const DemoRequests = ({ stop }: StopProps): ReactElement => {
  return (
    <div className="grid content-start gap-5 border-t p-4 sm:p-5 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
      <p className="text-sm text-pretty text-fd-muted-foreground">{stop.says}</p>
      <div aria-label={`Requests: ${stop.title}`} className="-m-3 flex flex-col gap-3 overflow-x-auto rounded-xl p-3 font-mono text-[0.8125rem] leading-relaxed whitespace-pre text-fd-foreground focus-inset" role="group" tabIndex={0}>
        {Array.map(stop.requests, ({ functionName, parameters }) => {
          return (
            <code key={functionName}>
              <span className="block text-fd-primary">{functionName}</span>
              {compactJson(parameters.Command)}
            </code>
          );
        })}
      </div>
    </div>
  );
};

/**
 * The panel of one stop: the picture and the requests. Every panel lies in the same place and keeps its room while
 * another is shown, so a change fades one into the next and moves nothing on the page; the picture takes the room that
 * shorter requests leave. The tabs would give a panel that is not shown the `hidden` attribute, which takes its room
 * away; `invisible` hides it as well, from a screen reader too.
 */
const DemoPanel = ({ stop }: StopProps): ReactElement => {
  const { alt, source } = CAPTURES[stop.capture];

  return (
    <TabsContent
      className="col-start-1 row-start-1 flex min-w-0 flex-col rounded-none bg-transparent p-0 transition-[opacity,visibility] duration-500 ease-out data-ending-style:invisible data-ending-style:opacity-0 data-hidden:invisible data-hidden:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none"
      hidden={false}
      keepMounted
      tabIndex={-1}
      value={stop.capture}
    >
      <div className="relative aspect-video w-full grow">
        <img alt={alt} className="absolute inset-0 size-full bg-black object-cover" decoding="async" height={720} loading="lazy" src={source} width={1280} />
      </div>
      <DemoRequests stop={stop} />
    </TabsContent>
  );
};

/**
 * The demo: a few things a reader can do to the stage, each with the picture it rendered and the requests that do it,
 * as a tab list whose arrow keys show a stop as they reach it.
 */
export const LandingDemo = (): ReactElement => {
  return (
    <Tabs className="my-0 min-w-0 gap-4 overflow-visible rounded-none border-0 bg-transparent" defaultValue={Array.headNonEmpty(LANDING_DEMO).capture}>
      <TabsList activateOnFocus aria-label="What you can do" className="grid grid-cols-2 gap-x-5 gap-y-0 overflow-visible px-0 md:grid-cols-4">
        {Array.map(LANDING_DEMO, (stop) => {
          return <DemoTab key={stop.capture} stop={stop} />;
        })}
      </TabsList>
      <div className="grid overflow-hidden rounded-xl border bg-fd-card">
        {Array.map(LANDING_DEMO, (stop) => {
          return <DemoPanel key={stop.capture} stop={stop} />;
        })}
      </div>
    </Tabs>
  );
};

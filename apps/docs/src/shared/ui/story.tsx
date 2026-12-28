import { Array, Boolean, Predicate } from 'effect';
import { type ReactElement, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { STORYBOOK_BASE, STORYBOOK_URL } from 'virtual:docs-site';

import { type StoryId, tellsOfDrawnStory } from '#src/shared/model/embedded-story.ts';

/**
 * What a story's frame may do: run the Storybook's scripts, and load them and their fonts as this site's. It can open
 * no window, send no form, start no download and lead the page nowhere. Both sides are of one origin, so this keeps a
 * story in its place and is no wall against a hostile one.
 */
const FRAME_RIGHTS = 'allow-scripts allow-same-origin';

/**
 * How far below or above the window a story starts to load, so that it is mostly there when the reader arrives and
 * costs one who stops before it nothing.
 */
const NEARNESS = '400px 0px';

/**
 * Whether the reader has come near the element, which stays so from then on. It is no in the prerendered page and
 * without JavaScript.
 */
const useIsNear = (elementRef: RefObject<Element | null>): boolean => {
  const [isNear, setIsNear] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const hasCome = Array.some(entries, ({ isIntersecting }) => {
          return isIntersecting;
        });

        if (hasCome) {
          setIsNear(true);
          observer.disconnect();
        }
      },
      {
        rootMargin: NEARNESS,
      },
    );

    if (Predicate.isNotNull(elementRef.current)) {
      observer.observe(elementRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, [elementRef]);

  return isNear;
};

/**
 * Whether the Storybook in the frame has said that its story is drawn. A frame with anything else in it, such as the
 * page for an address without one, never does.
 */
const useIsDrawn = (frameRef: RefObject<HTMLIFrameElement | null>): boolean => {
  const [isDrawn, setIsDrawn] = useState(false);

  useEffect(() => {
    const listening = new AbortController();

    addEventListener(
      'message',
      ({ data, origin, source }: MessageEvent<unknown>) => {
        const isFromFrame = Predicate.isNotNull(source) && source === frameRef.current?.contentWindow;

        if (Boolean.every([isFromFrame, origin === location.origin]) && Predicate.isString(data) && tellsOfDrawnStory(data)) {
          setIsDrawn(true);
        }
      },
      {
        signal: listening.signal,
      },
    );

    return () => {
      listening.abort();
    };
  }, [frameRef]);

  return isDrawn;
};

/**
 * Props of {@link Story}: the story and what the page says of it.
 */
interface StoryProps {
  /**
   * A line about it, below it.
   */
  readonly children?: ReactNode;
  /**
   * The height of the window the story is shown in, in CSS pixels.
   */
  readonly height: number;
  /**
   * The story's id, the end of its address in the Storybook.
   */
  readonly id: StoryId;
  /**
   * What it shows, for a reader who does not see it.
   */
  readonly title: string;
  /**
   * The width of the window the story is shown in, in CSS pixels.
   */
  readonly width: number;
}

/**
 * Props of {@link StoryFrame}: the story, whether it is drawn, and the hold of its frame.
 */
interface StoryFrameProps extends Omit<StoryProps, 'children'> {
  readonly frameRef: RefObject<HTMLIFrameElement | null>;
  readonly isDrawn: boolean;
}

/**
 * The story itself, as a window of its own size made as wide as the box round it. It is a picture to look at: `inert`
 * keeps the keyboard, a click and the wheel out of it, and the Storybook keeps a story in an inert frame from taking
 * the focus by a script, which `inert` allows. The frame has the colour scheme of the page, which a browser hands on to
 * what is in it.
 */
const StoryFrame = ({ frameRef, height, id, isDrawn, title, width }: StoryFrameProps): ReactElement => {
  return (
    <div aria-hidden={!isDrawn} aria-label={title} className={`absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none ${isDrawn ? 'opacity-100' : 'opacity-0'}`} role="img">
      <iframe
        className="block max-w-none origin-top-left border-0"
        inert
        ref={frameRef}
        sandbox={FRAME_RIGHTS}
        src={`${STORYBOOK_BASE}iframe.html?id=${id}&viewMode=story`}
        style={{
          height,
          scale: `tan(atan2(100cqw, ${width}px))`,
          width,
        }}
        title={title}
      />
    </div>
  );
};

/**
 * A story of the repository's Storybook in a page, live: it is loaded as the reader comes near it, in a place that is
 * kept for it from the start. Until it is drawn, and for good where there is no Storybook beside the site or no
 * JavaScript, the place says what belongs there and points to the link below it, which leads to the Storybook online.
 */
export const Story = ({ children, height, id, title, width }: StoryProps): ReactElement => {
  const placeRef = useRef<HTMLDivElement>(null);
  const isNear = useIsNear(placeRef);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const isDrawn = useIsDrawn(frameRef);

  return (
    <figure className="not-prose my-6 flex flex-col gap-2.5" data-story={id}>
      <div
        className="@container relative overflow-hidden rounded-xl bg-fd-card ring-1 ring-fd-border"
        ref={placeRef}
        style={{
          aspectRatio: `${width} / ${height}`,
        }}
      >
        <div className={`absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-6 text-center text-sm text-balance ${isDrawn ? 'invisible' : ''}`}>
          <p className="font-medium text-fd-foreground">{title}</p>
          <p className="text-fd-muted-foreground">If nothing appears here, follow the link below.</p>
        </div>
        {isNear ? <StoryFrame frameRef={frameRef} height={height} id={id} isDrawn={isDrawn} title={title} width={width} /> : null}
      </div>
      <figcaption className="flex flex-col items-start gap-1 text-sm text-pretty text-fd-muted-foreground">
        {children}
        <a className="font-medium text-fd-foreground underline underline-offset-4" href={`${STORYBOOK_URL}?path=/story/${id}`}>
          Try it in the Storybook
        </a>
      </figcaption>
    </figure>
  );
};

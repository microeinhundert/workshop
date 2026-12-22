import { Predicate } from 'effect';
import type { ReactElement, ReactNode } from 'react';

import { type CaptureName, CAPTURES } from '#src/shared/model/captures.ts';

/**
 * Props of {@link Picture}: the picture's name, and the classes that size it.
 */
interface PictureProps {
  readonly className?: string;
  readonly name: CaptureName;
}

/**
 * A picture of the stage at its own shape, its place kept while it loads.
 */
export const Picture = ({ className = '', name }: PictureProps): ReactElement => {
  const { alt, source } = CAPTURES[name];

  return <img alt={alt} className={`m-0 aspect-video w-full bg-black object-cover ${className}`} decoding="async" height={720} loading="lazy" src={source} width={1280} />;
};

/**
 * Props of {@link Capture}: the picture's name and what the page says of it.
 */
interface CaptureProps {
  readonly children?: ReactNode;
  readonly name: CaptureName;
}

/**
 * A picture of the stage in a page, with a line about it below.
 */
export const Capture = ({ children, name }: CaptureProps): ReactElement => {
  return (
    <figure className="not-prose my-6 flex flex-col gap-2.5">
      <Picture className="rounded-xl ring-1 ring-fd-border" name={name} />
      {Predicate.isNullish(children) ? null : <figcaption className="text-sm text-pretty text-fd-muted-foreground">{children}</figcaption>}
    </figure>
  );
};

/**
 * Props of {@link Look}: the picture's name, what it shows in a word or two, the fields that make it and what the page
 * says of it.
 */
interface LookProps {
  readonly children?: ReactNode;
  readonly fields?: string;
  readonly name: CaptureName;
  readonly title: string;
}

/**
 * One picture of a set: the picture, its title with the fields of the request that make it, and a line about it.
 */
export const Look = ({ children, fields, name, title }: LookProps): ReactElement => {
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <Picture className="rounded-lg ring-1 ring-fd-border" name={name} />
      <figcaption className="flex min-w-0 flex-col gap-1 text-sm">
        <span className="font-medium text-fd-foreground">{title}</span>
        {Predicate.isUndefined(fields) ? null : <code className="w-fit max-w-full rounded-md border bg-fd-muted px-1.5 py-0.5 font-mono text-xs wrap-anywhere text-fd-foreground">{fields}</code>}
        <span className="text-pretty text-fd-muted-foreground">{children}</span>
      </figcaption>
    </figure>
  );
};

/**
 * Props of {@link Looks}: the pictures of the set.
 */
interface LooksProps {
  readonly children: ReactNode;
}

/**
 * A set of pictures side by side, two in a row from a phone's width up.
 */
export const Looks = ({ children }: LooksProps): ReactElement => {
  return <div className="not-prose my-6 grid gap-x-5 gap-y-7 sm:grid-cols-2">{children}</div>;
};

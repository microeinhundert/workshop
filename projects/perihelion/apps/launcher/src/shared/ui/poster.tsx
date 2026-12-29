import type { ReactElement, ReactNode } from 'react';

import '#src/shared/ui/poster.css';

/**
 * Props of {@link Poster}: its parts, each in its place.
 */
interface PosterProps {
  readonly actions: ReactNode;
  /**
   * What became of a refused command, which stands in place of the words, none until one was.
   */
  readonly alert: ReactNode;
  /**
   * How far what goes on is, at the end of the title.
   */
  readonly figure: ReactNode;
  /**
   * What lies over the name.
   */
  readonly timeline: ReactNode;
  readonly title: ReactNode;
  readonly words: ReactNode;
  /**
   * What the words are called in the document, by which the title is described.
   */
  readonly wordsAnchor: string;
}

/**
 * A screen to look at while something goes on: below the name, at the foot of the window,
 * one or two sentences over the title they belong to, with what can be done beside it.
 */
export const Poster = ({ actions, alert, figure, timeline, title, words, wordsAnchor }: PosterProps): ReactElement => {
  return (
    <div className="poster">
      {timeline}
      <div className="poster-band">
        <div className="poster-words" id={wordsAnchor}>
          {words}
        </div>
        <div className="poster-alert">{alert}</div>
      </div>
      <div className="poster-foot">
        <div className="poster-title">
          {title}
          {figure}
        </div>
        <div className="poster-actions">{actions}</div>
      </div>
    </div>
  );
};

import { Predicate } from 'effect';
import { type RefObject, useEffect, useRef } from 'react';

import type { ReportsPlace } from '#src/pages/launcher-page/use-reports-place.ts';

/**
 * The parts of the reports that take the focus or are asked whether they hold it.
 */
interface ReportsParts {
  /**
   * The quiet line that opens the place.
   */
  readonly lineRef: RefObject<HTMLButtonElement | null>;
  readonly panelRef: RefObject<HTMLElement | null>;
  readonly titleRef: RefObject<HTMLHeadingElement | null>;
}

/**
 * Whether the person is at the open reports, whose focus nothing else may take.
 */
export const isAtReports = (): boolean => {
  return Predicate.isNotNullish(document.activeElement?.closest('.reports[data-open="true"]'));
};

/**
 * Takes the focus into a place the person opened, and back to the line that opens it once it has closed over the
 * focus. The question takes none: it is there from the start, and holds nothing up.
 */
export const useReportsFocus = ({ isAsked, isOpen }: ReportsPlace): ReportsParts => {
  const lineRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const isTaken = isOpen && !isAsked;

  useEffect(() => {
    if (isTaken) {
      titleRef.current?.focus();
    }
  }, [isTaken]);

  useEffect(() => {
    if (!isOpen && panelRef.current?.contains(document.activeElement) === true) {
      lineRef.current?.focus();
    }
  }, [isOpen]);

  return {
    lineRef,
    panelRef,
    titleRef,
  };
};

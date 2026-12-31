import type { Option } from 'effect';

import type { PlaceId } from '#src/features/map/model/place-id.ts';

/**
 * A link: what it leads to in full, and the short mark that stands for it on a block.
 */
export interface MapLink {
  readonly label: string;
  readonly mark: string;
  readonly url: string;
}

/**
 * What hangs on a block: something that has to happen once the
 * block is done. It says its title alone until it is opened.
 */
export interface MapAttachment {
  readonly caption: string;
  readonly details: readonly string[];
  readonly id: PlaceId;
  /**
   * Whether it is due now.
   */
  readonly isDue: boolean;
  readonly links: readonly MapLink[];
  readonly title: string;
}

/**
 * One piece of work.
 */
export interface MapBlock {
  readonly attachments: readonly MapAttachment[];
  readonly details: readonly string[];
  readonly id: PlaceId;
  /**
   * Whether it goes on now.
   */
  readonly isActive: boolean;
  /**
   * What it does right now, which stands before the details.
   */
  readonly lead: Option.Option<string>;
  readonly links: readonly MapLink[];
  /**
   * Says in words where its lines lead, for whoever does not see them.
   */
  readonly next: Option.Option<string>;
  /**
   * Stands over the title.
   */
  readonly status: Option.Option<string>;
  readonly title: string;
  readonly warning: Option.Option<string>;
}

/**
 * How far a step of a group is.
 */
export type StepProgress = 'active' | 'done' | 'open';

/**
 * A step of a group, with its state in words, which the bar shows in colour alone.
 */
export interface MapStep {
  readonly link: Option.Option<MapLink>;
  readonly progress: StepProgress;
  readonly status: string;
  readonly title: string;
}

/**
 * How far a group is, step by step.
 */
export interface MapProgress {
  /**
   * What the press says that shows the steps.
   */
  readonly label: string;
  readonly steps: readonly MapStep[];
  readonly summary: string;
}

/**
 * Blocks that belong together.
 */
export interface MapGroup {
  /**
   * Blocks that stand beside the line of the others.
   */
  readonly beside: readonly MapBlock[];
  readonly id: PlaceId;
  /**
   * Blocks that stand in line, one under another.
   */
  readonly line: readonly MapBlock[];
  readonly progress: Option.Option<MapProgress>;
  readonly text: Option.Option<string>;
  readonly title: string;
}

/**
 * That one block leads to another.
 */
export interface MapConnection {
  readonly from: PlaceId;
  /**
   * Whether the two follow each other in one sequence. One column draws these alone: any other line would run through
   * the blocks between its ends there, so the block it leaves says it in words.
   */
  readonly isInSequence: boolean;
  readonly to: PlaceId;
}

/**
 * All that a map shows. The IDs of its groups, blocks and attachments differ from each other.
 */
export interface FlowMapDescription {
  readonly connections: readonly MapConnection[];
  readonly groups: readonly MapGroup[];
}

/**
 * All blocks of a group, in the order they are read.
 */
export const blocksOf = ({ beside, line }: MapGroup): readonly MapBlock[] => {
  return [...beside, ...line];
};

import { Array, Option, pipe, String, Struct } from 'effect';

import { blocksOf, type FlowMapDescription, type MapAttachment, type MapBlock, type MapGroup, type MapLink, type MapStep } from '#src/features/map/model/flow-map-description.ts';

/**
 * Texts as sentences, one after another. A text that ends in no mark of its own gets a full stop.
 */
const sentences = (texts: readonly string[]) => {
  return pipe(
    texts,
    Array.map((text) => {
      return pipe(text, String.trim, String.replace(/(?<![.!?:…])$/u, '.'));
    }),
    Array.join(' '),
  );
};

/**
 * A step with its state.
 */
export const stepInWords = ({ status, title }: MapStep): string => {
  return `${status}: ${title}`;
};

/**
 * What links lead to, where there are any.
 */
export const linksInWords = (links: readonly MapLink[]): Option.Option<string> => {
  return pipe(links, Array.map(Struct.get('label')), Option.liftPredicate(Array.isReadonlyArrayNonEmpty), Option.map(Array.join(', ')));
};

/**
 * What an attachment says.
 */
const attachmentWords = ({ caption, details, links, title }: MapAttachment, isOpen: boolean): readonly string[] => {
  return [`${caption}: ${title}`, ...(isOpen ? [...details, ...Option.toArray(linksInWords(links))] : [])];
};

/**
 * What a block says, and what hangs on it.
 */
const blockWords = ({ attachments, details, lead, next, status, title, warning }: MapBlock, isOpen: boolean): readonly string[] => {
  return [
    title,
    ...Array.getSomes([status, lead]),
    ...details,
    ...Array.getSomes([warning, next]),
    ...Array.flatMap(attachments, (attachment) => {
      return attachmentWords(attachment, isOpen);
    }),
  ];
};

/**
 * What a group says, and every block of it.
 */
const groupWords = (group: MapGroup, isOpen: boolean): readonly string[] => {
  const { progress, text, title } = group;

  const summary = Option.map(progress, (shown) => {
    return shown.summary;
  });

  const steps = Array.flatMap(Option.toArray(progress), (shown) => {
    return Array.map(isOpen ? shown.steps : [], stepInWords);
  });

  return [
    title,
    ...Array.getSomes([summary, text]),
    ...steps,
    ...Array.flatMap(blocksOf(group), (block) => {
      return blockWords(block, isOpen);
    }),
  ];
};

/**
 * Says in words what a map shows, for whoever does not see it.
 */
export const mapWords = ({ groups }: FlowMapDescription, isOpen: boolean): string => {
  return sentences(
    Array.flatMap(groups, (group) => {
      return groupWords(group, isOpen);
    }),
  );
};

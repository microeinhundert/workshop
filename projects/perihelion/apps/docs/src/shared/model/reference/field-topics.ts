import { LookupTable } from '@microeinhundert/effect-kit';
import type { FixtureParameters, ScreenLayer } from '@microeinhundert/perihelion-remote-control';
import type { StageField } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Option, pipe, Record } from 'effect';

import { inReadingOrder } from '#src/shared/model/reference/fields-in-order.ts';

/**
 * What each channel of a moving head is about, as the pages of a desk's encoders
 * group them, so a channel the client adds fails the type check until it has a topic.
 */
const HEAD_TOPICS = LookupTable.make<keyof FixtureParameters, string>({
  animationWheel: 'Gobos and prism',
  animationWheelSpeed: 'Gobos and prism',
  color: 'Colour',
  colorWheel: 'Colour',
  cto: 'Colour',
  cyan: 'Colour',
  dimmer: 'Light',
  focusDistance: 'Beam',
  framing: 'Framing',
  framingRotation: 'Framing',
  heavyFrost: 'Beam',
  iris: 'Beam',
  lightFrost: 'Beam',
  magenta: 'Colour',
  moveSpeed: 'Position',
  pan: 'Position',
  prism: 'Gobos and prism',
  prismAngle: 'Gobos and prism',
  prismSpeed: 'Gobos and prism',
  rotatingGobo: 'Gobos and prism',
  rotatingGoboAngle: 'Gobos and prism',
  rotatingGoboSpeed: 'Gobos and prism',
  shutter: 'Light',
  shutterMode: 'Light',
  staticGobo: 'Gobos and prism',
  staticGoboSpeed: 'Gobos and prism',
  strobeRate: 'Light',
  tilt: 'Position',
  yellow: 'Colour',
  zoom: 'Beam',
});

/**
 * What each field of a layer of a picture is about, so a field
 * the client adds fails the type check until it has a topic.
 */
const LAYER_TOPICS = LookupTable.make<keyof ScreenLayer, string>({
  beats: 'Movement',
  blend: 'Light and colour',
  contrast: 'Light and colour',
  count: 'Form',
  curve: 'Movement',
  density: 'Form',
  detail: 'Form',
  direction: 'Movement',
  distortion: 'Form',
  draw: 'The drawing',
  drawing: 'What it draws',
  drawOrder: 'The drawing',
  effects: 'Effects',
  elements: 'The drawing',
  fill: 'The drawing',
  first: 'Form',
  generator: 'What it draws',
  glow: 'Light and colour',
  isMirroredAcross: 'Place and size',
  isMirroredUp: 'Place and size',
  level: 'Light and colour',
  mask: 'The mask',
  name: 'What it draws',
  outline: 'The drawing',
  paint: 'The drawing',
  palette: 'Light and colour',
  paletteShift: 'Light and colour',
  phase: 'Movement',
  positionAcross: 'Place and size',
  positionUp: 'Place and size',
  repeatAcross: 'Place and size',
  repeatUp: 'Place and size',
  reveal: 'The drawing',
  revealAngle: 'The drawing',
  revealKind: 'The drawing',
  rotation: 'Place and size',
  scale: 'Place and size',
  second: 'Form',
  seed: 'What it draws',
  segments: 'Form',
  softness: 'Form',
  stretch: 'Place and size',
  trace: 'The drawing',
  width: 'Form',
});

/**
 * Fields by the topics a table has for them, the topics in the order
 * their first field is read in; none where the table lacks one of them.
 */
const groupedBy = (fields: readonly StageField[], topicOf: (name: string) => Option.Option<string>) => {
  const placed = Array.map(inReadingOrder(fields), (field) => {
    return Option.map(topicOf(field.name), (topic) => {
      return {
        field,
        topic,
      };
    });
  });

  return Option.map(Option.all(placed), (channels) => {
    return pipe(
      channels,
      Array.groupBy(({ topic }) => {
        return topic;
      }),
      Record.map(
        Array.map(({ field }) => {
          return field;
        }),
      ),
      Record.toEntries,
    );
  });
};

/**
 * A moving head's channels or the fields of a layer by what they are about, the
 * topics in the order their first field is read in; none for any other fields.
 */
export const byTopic = (fields: readonly StageField[]) => {
  return Option.orElse(groupedBy(fields, HEAD_TOPICS.lookup), () => {
    return groupedBy(fields, LAYER_TOPICS.lookup);
  });
};

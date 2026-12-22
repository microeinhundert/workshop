import { LookupTable } from '@microeinhundert/effect-kit';
import type { StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';

/**
 * The index the page's own `view` variable takes for each View: its nav button's position (`GLOSSARY.md`, "View").
 */
const VIEW_INDICES = LookupTable.make<StageView, number>({
  booth: 3,
  crane: 2,
  floor: 0,
  'front-row': 7,
  hall: 6,
  'in-crowd': 1,
  solo: 4,
  stage: 5,
});

/**
 * The index of a view in the page's own view table, which the hook selects it by.
 */
export const viewIndex = (view: StageView) => {
  return VIEW_INDICES.get(view);
};

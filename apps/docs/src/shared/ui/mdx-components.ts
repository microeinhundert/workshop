import { Accordion, Accordions } from 'fumadocs-ui/components/accordion';
import { Step, Steps } from 'fumadocs-ui/components/steps';
import { Tab, Tabs } from 'fumadocs-ui/components/tabs';
import defaultMdxComponents from 'fumadocs-ui/mdx';

import { Decision } from '#src/shared/ui/decision-badge.tsx';
import { HookFlow } from '#src/shared/ui/hook-flow.tsx';
import { PolicyGlance } from '#src/shared/ui/policy-glance.tsx';

/**
 * The components a page of `content/docs/` may use without importing them: fumadocs' defaults (code blocks, cards,
 * callouts), its steps, tabs and accordions, and the site's own decision badge, diagram of a hook call and the "At a
 * glance" card of a page of Built-in Policies, which the build generates.
 */
export const MDX_COMPONENTS = {
  ...defaultMdxComponents,
  Accordion,
  Accordions,
  Decision,
  HookFlow,
  PolicyGlance,
  Step,
  Steps,
  Tab,
  Tabs,
};

import { Accordion, Accordions } from 'fumadocs-ui/components/accordion';
import { Step, Steps } from 'fumadocs-ui/components/steps';
import { Tab, Tabs } from 'fumadocs-ui/components/tabs';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import { CONTRIBUTION } from 'virtual:docs-site';

/**
 * The components a page of `content/docs/` may use without importing them: fumadocs' defaults (code blocks, cards,
 * callouts), its steps, tabs and accordions, and the project's own, which its contribution lists.
 */
export const MDX_COMPONENTS = {
  ...defaultMdxComponents,
  Accordion,
  Accordions,
  Step,
  Steps,
  Tab,
  Tabs,
  ...CONTRIBUTION.mdxComponents,
};

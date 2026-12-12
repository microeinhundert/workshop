import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
import { childNamedMessages } from '../child-named-messages.ts';
import { componentFileKind } from '../component-file-kind.ts';
import { componentNamePrefix } from '../component-name-prefix.ts';
import { componentPropsDoc } from '../component-props-doc.ts';
import { controlledValueNeedsInput } from '../controlled-value-needs-input.ts';
import { eachObjectRows } from '../each-object-rows.ts';
import { noChangedAfterLoaded } from '../no-changed-after-loaded.ts';
import { noClassnamesInClass } from '../no-classnames-in-class.ts';
import { noDomOutsidePrimitives } from '../no-dom-outside-primitives.ts';
import { noEffectRunInComponents } from '../no-effect-run-in-components.ts';
import { noPropCopyInInit } from '../no-prop-copy-in-init.ts';
import { noSceneStart } from '../no-scene-start.ts';
import { noSkeletonComponents } from '../no-skeleton-components.ts';
import { noSpreadViewChildren } from '../no-spread-view-children.ts';
import { noSubscriptionGlobalRead } from '../no-subscription-global-read.ts';
import { oneComponentPerFile } from '../one-component-per-file.ts';
import { pastTenseMessages } from '../past-tense-messages.ts';
import { pickCapturedContext } from '../pick-captured-context.ts';
import { preferControlledFormValue } from '../prefer-controlled-form-value.ts';
import { preferKitForm } from '../prefer-kit-form.ts';
import { uiDefinitionName } from '../ui-definition-name.ts';
import { uiSchemaTypeName } from '../ui-schema-type-name.ts';
import { viewFunctionCase } from '../view-function-case.ts';
import { viewFunctionOptions } from '../view-function-options.ts';

/**
 * Rules on Effect UI components, views, messages and their files.
 */
export const uiRules: RuleTable = {
  'child-named-messages': {
    level: 'error',
    rule: childNamedMessages,
  },
  'component-file-kind': {
    level: 'error',
    rule: componentFileKind,
  },
  'component-name-prefix': {
    level: 'error',
    rule: componentNamePrefix,
  },
  'component-props-doc': {
    level: 'error',
    rule: componentPropsDoc,
  },
  'controlled-value-needs-input': {
    level: 'error',
    rule: controlledValueNeedsInput,
  },
  'each-object-rows': {
    level: 'off',
    note: 'Enabled for tests below, where the case tables are.',
    rule: eachObjectRows,
  },
  'no-changed-after-loaded': {
    level: 'error',
    rule: noChangedAfterLoaded,
  },
  'no-classnames-in-class': {
    level: 'error',
    rule: noClassnamesInClass,
  },
  'no-dom-outside-primitives': {
    level: 'error',
    rule: noDomOutsidePrimitives,
  },
  'no-effect-run-in-components': {
    level: 'error',
    rule: noEffectRunInComponents,
  },
  'no-prop-copy-in-init': {
    level: 'error',
    rule: noPropCopyInInit,
  },
  'no-scene-start': {
    level: 'off',
    note: 'Enabled for tests below; only a test renders a scene.',
    rule: noSceneStart,
  },
  'no-skeleton-components': {
    level: 'error',
    rule: noSkeletonComponents,
  },
  'no-spread-view-children': {
    level: 'error',
    rule: noSpreadViewChildren,
  },
  'no-subscription-global-read': {
    level: 'error',
    rule: noSubscriptionGlobalRead,
  },
  'one-component-per-file': {
    level: 'error',
    rule: oneComponentPerFile,
  },
  'past-tense-messages': {
    level: 'error',
    rule: pastTenseMessages,
  },
  'pick-captured-context': {
    level: 'error',
    rule: pickCapturedContext,
  },
  'prefer-controlled-form-value': {
    level: 'error',
    rule: preferControlledFormValue,
  },
  'prefer-kit-form': {
    level: 'error',
    rule: preferKitForm,
  },
  'ui-definition-name': {
    level: 'error',
    rule: uiDefinitionName,
  },
  'ui-schema-type-name': {
    level: 'error',
    rule: uiSchemaTypeName,
  },
  'view-function-case': {
    level: 'error',
    rule: viewFunctionCase,
  },
  'view-function-options': {
    level: 'error',
    rule: viewFunctionOptions,
  },
};

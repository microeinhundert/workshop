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
import { oneComponentPerFile } from '../one-component-per-file.ts';
import { pastTenseMessages } from '../past-tense-messages.ts';
import { pickCapturedContext } from '../pick-captured-context.ts';
import { preferControlledFormValue } from '../prefer-controlled-form-value.ts';
import { preferKitForm } from '../prefer-kit-form.ts';
import { preferStudioSelect } from '../prefer-studio-select.ts';
import { routerSubscriptionInRoot } from '../router-subscription-in-root.ts';
import { uiDefinitionName } from '../ui-definition-name.ts';
import { uiSchemaTypeName } from '../ui-schema-type-name.ts';
import { viewFunctionCase } from '../view-function-case.ts';
import { viewFunctionOptions } from '../view-function-options.ts';

/**
 * Rules on Effect UI components, views, messages and their files.
 */
export const uiRules = {
  'child-named-messages': childNamedMessages,
  'component-file-kind': componentFileKind,
  'component-name-prefix': componentNamePrefix,
  'component-props-doc': componentPropsDoc,
  'controlled-value-needs-input': controlledValueNeedsInput,
  'each-object-rows': eachObjectRows,
  'no-changed-after-loaded': noChangedAfterLoaded,
  'no-classnames-in-class': noClassnamesInClass,
  'no-dom-outside-primitives': noDomOutsidePrimitives,
  'no-effect-run-in-components': noEffectRunInComponents,
  'no-prop-copy-in-init': noPropCopyInInit,
  'no-scene-start': noSceneStart,
  'no-skeleton-components': noSkeletonComponents,
  'no-spread-view-children': noSpreadViewChildren,
  'one-component-per-file': oneComponentPerFile,
  'past-tense-messages': pastTenseMessages,
  'pick-captured-context': pickCapturedContext,
  'prefer-controlled-form-value': preferControlledFormValue,
  'prefer-kit-form': preferKitForm,
  'prefer-studio-select': preferStudioSelect,
  'router-subscription-in-root': routerSubscriptionInRoot,
  'ui-definition-name': uiDefinitionName,
  'ui-schema-type-name': uiSchemaTypeName,
  'view-function-case': viewFunctionCase,
  'view-function-options': viewFunctionOptions,
};

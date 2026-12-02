import { Array } from 'effect';

import { metadataText } from '#src/features/commons/model/commons-metadata.ts';
import type { CommonsImageInfo } from '#src/features/commons/model/commons-responses.ts';
import { listParts } from '#src/shared/lib/evidence-texts.ts';
import { settingFromNames } from '#src/shared/model/setting-evidence.ts';
import type { SnapshotSetting } from '#src/shared/model/setting.ts';

/**
 * The categories of a file, each as its own text.
 */
const categoriesOf = (info: CommonsImageInfo) => {
  return Array.flatMap(Array.fromOption(metadataText(info, 'Categories')), listParts);
};

/**
 * What a file's categories say of where its photograph was taken: indoors or outdoors when they name only one, and
 * unknown when they name none or both, with the categories that name a place as its reasons.
 */
export const commonsSetting = (info: CommonsImageInfo): SnapshotSetting => {
  return settingFromNames('Category', categoriesOf(info));
};

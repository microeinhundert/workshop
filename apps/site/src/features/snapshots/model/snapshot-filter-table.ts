import type { SnapshotFilterChoice } from '#src/features/snapshots/model/snapshot-filter-choice.ts';
import { LOCATION_FILTER_CHOICES } from '#src/features/snapshots/model/snapshot-location-choices.ts';

/**
 * The filters the sidebar offers as choices, in the order it shows them.
 */
export const SNAPSHOT_FILTER_CHOICES: readonly SnapshotFilterChoice[] = [
  ...LOCATION_FILTER_CHOICES,
  {
    label: 'Licence',
    name: 'licenceMode',
    options: [
      {
        detail: 'With changes: CC0, public domain, CC BY, CC BY-SA',
        label: 'Commercial use',
        value: 'commercial',
      },
      {
        detail: 'Adds CC BY-NC, CC BY-NC-SA',
        label: 'Noncommercial too',
        value: 'noncommercial',
      },
    ],
  },
  {
    label: 'Original size',
    name: 'minMegapixels',
    options: [
      {
        label: 'Any size',
        value: '',
      },
      {
        label: 'At least 2 MP',
        value: '2',
      },
      {
        label: 'At least 6 MP',
        value: '6',
      },
      {
        label: 'At least 12 MP',
        value: '12',
      },
      {
        label: 'At least 24 MP',
        value: '24',
      },
    ],
  },
  {
    label: 'Orientation',
    name: 'orientation',
    options: [
      {
        label: 'Any orientation',
        value: 'any',
      },
      {
        label: 'Landscape',
        value: 'landscape',
      },
      {
        label: 'Portrait',
        value: 'portrait',
      },
      {
        label: 'Square',
        value: 'square',
      },
    ],
  },
  {
    label: 'Aspect ratio',
    name: 'aspect',
    options: [
      {
        label: 'Any aspect ratio',
        value: 'any',
      },
      {
        label: '3:2',
        value: '3:2',
      },
      {
        label: '4:3',
        value: '4:3',
      },
      {
        label: '16:9',
        value: '16:9',
      },
      {
        label: '1:1',
        value: '1:1',
      },
    ],
  },
  {
    label: 'Camera',
    name: 'camera',
    options: [
      {
        label: 'Any camera',
        value: 'any',
      },
      {
        label: 'A camera',
        value: 'camera',
      },
      {
        label: 'A phone',
        value: 'phone',
      },
    ],
  },
  {
    label: 'Setting',
    name: 'setting',
    options: [
      {
        label: 'Indoors or outdoors',
        value: 'any',
      },
      {
        detail: 'By the photo’s categories',
        label: 'Indoors',
        value: 'indoor',
      },
      {
        detail: 'By the photo’s categories',
        label: 'Outdoors',
        value: 'outdoor',
      },
    ],
  },
  {
    label: 'Photos with no setting evidence',
    name: 'settingMode',
    options: [
      {
        label: 'Keep them',
        value: 'lenient',
      },
      {
        label: 'Leave them out (strict)',
        value: 'strict',
      },
    ],
  },
  {
    label: 'Authenticity',
    name: 'authenticity',
    options: [
      {
        detail: 'No AI, stylized or heavily processed photos',
        label: 'Reviewable',
        value: 'reviewable',
      },
      {
        detail: 'Only photos the creator declares so',
        label: 'Straight out of camera',
        value: 'sooc-declared',
      },
    ],
  },
];

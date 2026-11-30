import type { SnapshotFilterName } from '#src/shared/model/snapshot-query.ts';

/**
 * One choice of a filter: the value its address carries, empty for no value, and how it reads.
 */
export interface SnapshotFilterOption {
  readonly label: string;
  readonly value: string;
}

/**
 * A filter the sidebar offers as a list of choices: its name, its label and its choices, in the order it shows them.
 */
export interface SnapshotFilterChoice {
  readonly label: string;
  readonly name: SnapshotFilterName;
  readonly options: readonly SnapshotFilterOption[];
}

/**
 * The filters the sidebar offers as choices, in the order it shows them.
 */
export const SNAPSHOT_FILTER_CHOICES: readonly SnapshotFilterChoice[] = [
  {
    label: 'Licence',
    name: 'licenceMode',
    options: [
      {
        label: 'Commercial use with changes (CC0, public domain, CC BY, CC BY-SA)',
        value: 'commercial',
      },
      {
        label: 'Noncommercial too (adds CC BY-NC, CC BY-NC-SA)',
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
        label: 'Indoors, by the photo’s categories',
        value: 'indoor',
      },
      {
        label: 'Outdoors, by the photo’s categories',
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
        label: 'Reviewable: no AI, stylized or heavily processed photos',
        value: 'reviewable',
      },
      {
        label: 'Only photos the creator declares straight out of camera',
        value: 'sooc-declared',
      },
    ],
  },
];

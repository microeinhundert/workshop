import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { expectInterface, expectManifest, expectSnapshot, repeated } from '#tests/helpers/chatgpt-interface.ts';
import { pngBytes, svgBytes } from '#tests/helpers/image-bytes.ts';
import { PLUGIN_FILES } from '#tests/helpers/plugin-fixture.ts';
import { pluginSnapshot, withoutFile } from '#tests/helpers/plugin-snapshot.ts';

/**
 * Every link and branding image of a complete submission listing.
 */
const COMPLETE_LISTING = {
  composerIcon: './assets/icon.svg',
  logo: './assets/logo.svg',
  privacyPolicyURL: 'https://example.com/privacy',
  supportURL: 'https://example.com/support',
  termsOfServiceURL: 'https://example.com/terms',
  websiteURL: 'https://example.com',
};

/**
 * The image files a complete submission listing names.
 */
const COMPLETE_ASSETS = {
  'assets/icon.svg': svgBytes(64, 64),
  'assets/logo.svg': svgBytes(64, 64),
};

describe('Interface rules', () => {
  describe('checkInterface', () => {
    it.effect('reports a listing that is no object', () => {
      return Effect.gen(function* () {
        yield* expectInterface({
          fields: {},
          unexpected: ['plugin_interface_wrong_type'],
        });
        yield* expectManifest({
          expected: ['plugin_interface_wrong_type'],
          fields: {
            extensions: {
              'com.openai': {
                interface: 'x',
              },
            },
          },
        });
      });
    });

    it.effect('reads an absent listing as an empty one', () => {
      return expectManifest({
        expected: ['plugin_display_name_empty', 'plugin_short_description_missing', 'plugin_long_description_empty', 'plugin_developer_name_empty'],
        fields: {
          extensions: {},
        },
      });
    });

    it.effect('reads the listing of a codex manifest from its root', () => {
      return Effect.gen(function* () {
        const bound = yield* pluginSnapshot({
          '.codex-plugin/plugin.json': {
            ...PLUGIN_FILES['.codex-plugin/plugin.json'],
            interface: {
              ...PLUGIN_FILES['.codex-plugin/plugin.json'].interface,
              displayName: '',
            },
          },
        });

        yield* expectSnapshot({
          expected: ['plugin_display_name_empty'],
          snapshot: Effect.succeed(withoutFile(bound, 'plugin.json')),
        });
      });
    });
  });

  describe('listing links', () => {
    it.effect('accepts no links in a package', () => {
      return expectInterface({
        exact: true,
        fields: {},
      });
    });

    it.effect('checks the form of each link', () => {
      return expectInterface({
        expected: ['plugin_website_url_too_long', 'plugin_privacy_policy_url_format', 'plugin_terms_of_service_url_wrong_type', 'plugin_support_url_format'],
        fields: {
          privacyPolicyURL: 'http://example.com',
          supportURL: 'https://u:p@example.com',
          termsOfServiceURL: 7,
          websiteURL: repeated('x', 2049),
        },
      });
    });

    it.effect('requires every link to submit a plugin with a remote MCP server', () => {
      return expectInterface({
        expected: ['submission_website_url_required', 'submission_privacy_policy_url_required', 'submission_terms_of_service_url_required', 'submission_support_url_required'],
        fields: {},
        target: 'submission',
      });
    });

    it.effect('limits a link of a submission to 1024 characters', () => {
      return expectInterface({
        expected: ['submission_website_url_too_long'],
        fields: {
          ...COMPLETE_LISTING,
          websiteURL: `https://example.com/${repeated('a', 1100)}`,
        },
        files: COMPLETE_ASSETS,
        target: 'submission',
        unexpected: ['plugin_website_url_too_long', 'submission_privacy_policy_url_required'],
      });
    });

    it.effect('reports a malformed link once at submission, not again as too long', () => {
      return expectInterface({
        expected: ['plugin_website_url_format'],
        fields: {
          ...COMPLETE_LISTING,
          websiteURL: 'http://example.com',
        },
        files: COMPLETE_ASSETS,
        target: 'submission',
        unexpected: ['submission_website_url_required', 'submission_website_url_too_long'],
      });
    });

    it.effect('passes a complete submission listing', () => {
      return expectInterface({
        exact: true,
        fields: COMPLETE_LISTING,
        files: COMPLETE_ASSETS,
        target: 'submission',
      });
    });

    it.effect('does not require links of a submission without a remote server', () => {
      return Effect.gen(function* () {
        const snapshot = pluginSnapshot({
          ...COMPLETE_ASSETS,
          'plugin.json': {
            ...PLUGIN_FILES['plugin.json'],
            extensions: {
              'com.openai': {
                ...PLUGIN_FILES['plugin.json'].extensions['com.openai'],
                interface: {
                  ...PLUGIN_FILES['plugin.json'].extensions['com.openai'].interface,
                  ...COMPLETE_LISTING,
                  websiteURL: null,
                },
              },
            },
          },
        });

        yield* expectSnapshot({
          snapshot,
          target: 'submission',
          unexpected: ['submission_website_url_required'],
        });
      });
    });
  });

  describe('branding images', () => {
    it.effect('requires logo and composer icon only at submission', () => {
      return Effect.gen(function* () {
        yield* expectInterface({
          fields: {},
          unexpected: ['plugin_logo_path_missing', 'plugin_composer_icon_path_missing'],
        });
        yield* expectInterface({
          expected: ['plugin_logo_path_missing', 'plugin_composer_icon_path_missing'],
          fields: {},
          target: 'submission',
        });
      });
    });

    it.effect('reports the problem of a declared image on its own path', () => {
      return expectInterface({
        expected: ['branding_asset_path_missing_root_prefix', 'declared_asset_file_missing'],
        fields: {
          composerIcon: './assets/missing.png',
          logo: 'assets/logo.png',
        },
        files: {
          'assets/logo.png': pngBytes(64, 64),
        },
      });
    });

    it.effect('reports a declared image that is wrong in other ways', () => {
      return expectInterface({
        expected: ['image_file_format_unsupported', 'raster_image_not_square'],
        fields: {
          composerIcon: './assets/wide.png',
          logo: './assets/logo.txt',
        },
        files: {
          'assets/logo.txt': 'text',
          'assets/wide.png': pngBytes(64, 32),
        },
      });
    });

    it.effect('accepts PNG and SVG images', () => {
      return expectInterface({
        exact: true,
        fields: {
          composerIcon: './assets/icon.png',
          logo: './assets/logo.svg',
        },
        files: {
          'assets/icon.png': pngBytes(64, 64),
          'assets/logo.svg': svgBytes(64, 64),
        },
      });
    });

    it.effect('reports a path that names a folder', () => {
      return expectInterface({
        expected: ['declared_asset_not_regular_file'],
        fields: {
          logo: './assets',
        },
        files: {
          'assets/logo.svg': svgBytes(64, 64),
        },
      });
    });
  });
});

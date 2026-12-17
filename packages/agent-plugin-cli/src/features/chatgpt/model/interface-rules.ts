import { Array, Function, Option, pipe, Result, type Schema } from 'effect';

import { brandDiagnostics } from '#src/features/chatgpt/model/brand-colors.ts';
import { requireDeclaredImage } from '#src/features/chatgpt/model/declared-asset.ts';
import { defaultPromptDiagnostics } from '#src/features/chatgpt/model/default-prompts.ts';
import { type ListingScope, listingTextsDiagnostics } from '#src/features/chatgpt/model/listing-text.ts';
import { emptyObject } from '#src/features/chatgpt/model/manifest-identity.ts';
import type { PluginManifest } from '#src/features/chatgpt/model/plugin-manifest.ts';
import type { Target } from '#src/features/plugin/model/check-options.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { requireOptionalObject } from '#src/shared/model/json-shape.ts';
import { fieldOf, httpsUrl, readText, textDiagnostics, type TextReading, type TextRule } from '#src/shared/model/text-field.ts';

/**
 * What the listing is checked against: the package, its manifest, the target of the check and whether the plugin
 * declares a remote MCP server, whose submission needs the listing's links.
 */
export interface InterfaceScope {
  readonly manifest: PluginManifest;
  readonly remoteServer: boolean;
  readonly snapshot: PluginSnapshot;
  readonly target: Target;
}

/**
 * A link of the listing: its key under `interface` and the prefixes of its codes in a package and at submission.
 */
interface ListingLink {
  readonly code: string;
  readonly field: string;
  readonly submissionCode: string;
}

/**
 * A branding image of the listing: its key under `interface` and the code of its absence at submission.
 */
interface BrandingImage {
  readonly field: string;
  readonly missingCode: string;
}

/**
 * The links of the listing.
 */
const LISTING_LINKS: readonly ListingLink[] = [
  {
    code: 'plugin_website_url',
    field: 'websiteURL',
    submissionCode: 'submission_website_url',
  },
  {
    code: 'plugin_privacy_policy_url',
    field: 'privacyPolicyURL',
    submissionCode: 'submission_privacy_policy_url',
  },
  {
    code: 'plugin_terms_of_service_url',
    field: 'termsOfServiceURL',
    submissionCode: 'submission_terms_of_service_url',
  },
  {
    code: 'plugin_support_url',
    field: 'supportURL',
    submissionCode: 'submission_support_url',
  },
];

/**
 * The branding images of the listing.
 */
const BRANDING_IMAGES: readonly BrandingImage[] = [
  {
    field: 'logo',
    missingCode: 'plugin_logo_path_missing',
  },
  {
    field: 'composerIcon',
    missingCode: 'plugin_composer_icon_path_missing',
  },
];

/**
 * The most characters of a link in a package, and in the submission of a remote MCP plugin.
 */
const MAX_LINK_LENGTH = {
  package: 2048,
  submission: 1024,
};

/**
 * The format check of a listing link: an HTTPS URL without credentials.
 */
const listingUrl = httpsUrl({
  credentials: 'format',
  scheme: 'format',
});

/**
 * The rule of a link's text in a package.
 */
const linkRule = (listing: ListingScope, link: ListingLink): TextRule => {
  return {
    absent: 'allowed',
    code: link.code,
    file: listing.file,
    label: `interface.${link.field}`,
    lines: 'one',
    maxLength: MAX_LINK_LENGTH.package,
  };
};

/**
 * What the submission of a remote MCP plugin adds to a link: its presence, and the shorter limit on a link read
 * without problems.
 */
const submittedLinkDiagnostics = (listing: ListingScope, link: ListingLink, reading: TextReading): readonly Diagnostic[] => {
  if (Option.isNone(fieldOf(listing.iface, link.field))) {
    return [failure(`${link.submissionCode}_required`, listing.file, `interface.${link.field} is required to submit a plugin with a remote MCP server`)];
  }

  return pipe(
    reading.value,
    Option.map((text) => {
      return textDiagnostics(
        {
          ...linkRule(listing, link),
          code: link.submissionCode,
          maxLength: MAX_LINK_LENGTH.submission,
        },
        Option.some(text),
      );
    }),
    Option.getOrElse(Function.constant([])),
  );
};

/**
 * The problems of one link: its form, then, for the submission of a remote MCP plugin, its presence and shorter limit.
 */
const linkDiagnostics = (scope: InterfaceScope, listing: ListingScope, link: ListingLink): readonly Diagnostic[] => {
  const reading = readText(linkRule(listing, link), fieldOf(listing.iface, link.field), listingUrl);

  if (scope.target !== 'submission' || !scope.remoteServer) {
    return reading.diagnostics;
  }

  return [...reading.diagnostics, ...submittedLinkDiagnostics(listing, link, reading)];
};

/**
 * The problems of one branding image: its absence at submission, else the file it names.
 */
const imageDiagnostics = (scope: InterfaceScope, listing: ListingScope, image: BrandingImage): readonly Diagnostic[] => {
  const label = `interface.${image.field}`;

  return Option.match(fieldOf(listing.iface, image.field), {
    onNone: () => {
      if (scope.target !== 'submission') {
        return [];
      }

      return [failure(image.missingCode, listing.file, `${label} is required at submission and must name a square image`)];
    },
    onSome: (value) => {
      const rule = {
        base: '',
        file: listing.file,
        label,
        rootPrefix: true,
      };

      return pipe(requireDeclaredImage(scope.snapshot, rule, value), Result.getFailure, Option.toArray);
    },
  });
};

/**
 * The problems of a listing object.
 */
const listingDiagnostics = (scope: InterfaceScope, iface: Schema.JsonObject): readonly Diagnostic[] => {
  const listing: ListingScope = {
    file: scope.manifest.file,
    iface,
    target: scope.target,
  };

  return [
    ...listingTextsDiagnostics(listing),
    ...Array.flatMap(LISTING_LINKS, (link) => {
      return linkDiagnostics(scope, listing, link);
    }),
    ...brandDiagnostics(listing.file, iface),
    ...defaultPromptDiagnostics(listing.file, iface, scope.target),
    ...Array.flatMap(BRANDING_IMAGES, (image) => {
      return imageDiagnostics(scope, listing, image);
    }),
  ];
};

/**
 * The problems of the listing a manifest declares under `interface`: its texts, links, brand colors, starter prompts
 * and branding images. An absent listing is read as an empty one, so its required texts are reported.
 */
export const checkInterface = (scope: InterfaceScope): readonly Diagnostic[] => {
  const iface = requireOptionalObject(fieldOf(scope.manifest.openai, 'interface'), failure('plugin_interface_wrong_type', scope.manifest.file, 'interface must be an object'));

  return Result.match(iface, {
    onFailure: Array.of,
    onSuccess: (listing) => {
      return listingDiagnostics(scope, Option.getOrElse(listing, emptyObject));
    },
  });
};

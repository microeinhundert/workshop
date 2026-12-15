import { Function, Option, pipe, type Schema } from 'effect';

import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { isJsonObject } from '#src/shared/model/encoded-text.ts';
import { fieldOf, httpsUrl, matching, readText, textDiagnostics } from '#src/shared/model/text-field.ts';

/**
 * The layout a plugin follows: portable (`plugin.json`, `mcp.json` and the OpenAI fields under
 * `extensions["com.openai"]`) or codex (`.codex-plugin/plugin.json` declaring its content paths).
 */
export type PluginLayout = 'codex' | 'portable';

/**
 * A manifest's identity as read: its problems, and its name and version where they are valid.
 */
export interface Identity {
  readonly diagnostics: readonly Diagnostic[];
  readonly name: Option.Option<string>;
  readonly version: Option.Option<string>;
}

/**
 * A plugin name the host accepts.
 */
const HOST_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/u;

/**
 * A plugin name the portable schema accepts: lowercase, without doubled or trailing separators.
 */
const PORTABLE_NAME = /^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/u;

/**
 * A semantic version.
 */
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/u;

/**
 * An empty JSON object, for a field that is absent or of the wrong type.
 */
export const emptyObject = Function.constant<Schema.JsonObject>({});

/**
 * The host's name format.
 */
const hostName = matching(HOST_NAME, 'format', 'must start with a letter or digit and hold only letters, digits, - and _');

/**
 * The portable schema's name format.
 */
const portableName = matching(PORTABLE_NAME, 'format', 'must be lowercase letters, digits, dots and hyphens, starting and ending with a letter or digit, without -- or ..');

/**
 * The semantic version format.
 */
const semver = matching(SEMVER, 'not_semver', 'must be a semantic version, such as 1.0.0');

/**
 * The name's format check: the host's pattern always, and for a portable manifest also the portable schema's, so a
 * portable name must match both and is reported for the first it breaks.
 */
const nameFormat = (layout: PluginLayout) => {
  if (layout !== 'portable') {
    return hostName;
  }

  return (text: string) => {
    return Option.orElse(hostName(text), () => {
      return portableName(text);
    });
  };
};

/**
 * An object field of a JSON object, or an empty object when it is absent or no object.
 */
export const objectField = (json: Schema.JsonObject, key: string) => {
  return pipe(fieldOf(json, key), Option.filter(isJsonObject), Option.getOrElse(emptyObject));
};

/**
 * The problems of the author's name, which the host requires.
 */
const authorNameDiagnostics = (file: string, author: Schema.JsonObject): readonly Diagnostic[] => {
  const name = fieldOf(author, 'name');

  if (Option.isNone(name)) {
    return [failure('plugin_developer_missing', file, 'author.name is required')];
  }

  return textDiagnostics(
    {
      absent: 'allowed',
      code: 'plugin_author_name',
      file,
      label: 'author.name',
      lines: 'one',
      maxLength: 120,
    },
    name,
  );
};

/**
 * The problems of the author's optional email and URL.
 */
const authorContactDiagnostics = (file: string, author: Schema.JsonObject): readonly Diagnostic[] => {
  const email = textDiagnostics(
    {
      absent: 'allowed',
      code: 'plugin_author_email',
      file,
      label: 'author.email',
      lines: 'one',
      maxLength: 320,
    },
    fieldOf(author, 'email'),
  );

  const url = textDiagnostics(
    {
      absent: 'allowed',
      code: 'plugin_author_url',
      file,
      label: 'author.url',
      lines: 'one',
      maxLength: 2048,
    },
    fieldOf(author, 'url'),
    httpsUrl({
      credentials: 'has_credentials',
      scheme: 'not_https',
    }),
  );

  return [...email, ...url];
};

/**
 * The problems of the manifest's author: its name is required, its email and URL are optional.
 */
const authorDiagnostics = (file: string, json: Schema.JsonObject): readonly Diagnostic[] => {
  const author = fieldOf(json, 'author');

  if (Option.isSome(author) && !isJsonObject(author.value)) {
    return [failure('plugin_author_wrong_type', file, 'author must be an object')];
  }

  const fields = objectField(json, 'author');

  return [...authorNameDiagnostics(file, fields), ...authorContactDiagnostics(file, fields)];
};

/**
 * The problems of a manifest's description and homepage.
 */
const aboutDiagnostics = (file: string, json: Schema.JsonObject): readonly Diagnostic[] => {
  const description = textDiagnostics(
    {
      absent: 'missing',
      code: 'plugin_description',
      file,
      label: 'description',
      lines: 'many',
      maxLength: 1024,
    },
    fieldOf(json, 'description'),
  );

  const homepage = textDiagnostics(
    {
      absent: 'allowed',
      code: 'plugin_homepage',
      file,
      label: 'homepage',
      lines: 'one',
      maxLength: 2048,
    },
    fieldOf(json, 'homepage'),
    httpsUrl({
      credentials: 'format',
      scheme: 'format',
    }),
  );

  return [...description, ...homepage];
};

/**
 * Reads a manifest's name, which the host requires in its own format.
 */
const readName = (file: string, layout: PluginLayout, json: Schema.JsonObject) => {
  return readText(
    {
      absent: 'missing',
      code: 'plugin_name',
      file,
      label: 'name',
      lines: 'one',
      maxLength: 64,
    },
    fieldOf(json, 'name'),
    nameFormat(layout),
  );
};

/**
 * Reads a manifest's version, which the host requires as a semantic version.
 */
const readVersion = (file: string, json: Schema.JsonObject) => {
  return readText(
    {
      absent: 'missing',
      code: 'plugin_version',
      file,
      label: 'version',
      lines: 'one',
      maxLength: 64,
    },
    fieldOf(json, 'version'),
    semver,
  );
};

/**
 * Reads the identity of a manifest: name, version, description, author and homepage.
 */
export const readIdentity = (file: string, layout: PluginLayout, json: Schema.JsonObject): Identity => {
  const name = readName(file, layout, json);
  const version = readVersion(file, json);

  return {
    diagnostics: [...name.diagnostics, ...version.diagnostics, ...aboutDiagnostics(file, json), ...authorDiagnostics(file, json)],
    name: name.value,
    version: version.value,
  };
};

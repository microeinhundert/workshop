import { Array, Option, pipe, Predicate, Record, Result, type Schema } from 'effect';

import { entryAt, textAt } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type AgentScope, interfaceDiagnostics } from '#src/features/skill/model/skill-agent-interface.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { isJsonArray, isJsonObject, requireYaml } from '#src/shared/model/encoded-text.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * The keys a skill's `policy` may hold.
 */
const POLICY_KEYS: readonly string[] = ['allow_implicit_invocation', 'products'];

/**
 * The products a skill's policy may name.
 */
const PRODUCTS: readonly Schema.Json[] = ['CHAT', 'CODEX'];

/**
 * The keys a skill's `dependencies` may hold.
 */
const DEPENDENCY_KEYS: readonly string[] = ['tools'];

/**
 * The agent metadata file of a skill, relative to its folder.
 */
export const AGENT_FILE = 'agents/openai.yaml';

/**
 * Requires the agent file to be a regular file of valid UTF-8 YAML holding a mapping.
 */
const requireAgentMapping = (scope: AgentScope): Result.Result<Schema.JsonObject, Diagnostic> => {
  const entry = entryAt(scope.snapshot, scope.file);

  if (Option.isSome(entry) && entry.value.type !== 'file') {
    return Result.fail(failure('skill_agent_not_regular_file', scope.file, `${AGENT_FILE} must be a regular file`));
  }

  return pipe(
    textAt(scope.snapshot, scope.file),
    Result.fromOption(() => {
      return failure('skill_agent_invalid_utf8', scope.file, `${AGENT_FILE} must be valid UTF-8`);
    }),
    Result.flatMap((text) => {
      return Result.mapError(requireYaml(text), (message) => {
        return failure('skill_agent_yaml_malformed', scope.file, `${AGENT_FILE} must be valid YAML: ${message}`);
      });
    }),
    Result.filterOrFail(isJsonObject, () => {
      return failure('skill_agent_top_level_wrong_type', scope.file, `${AGENT_FILE} must hold a YAML mapping`);
    }),
  );
};

/**
 * The problems of the `interface` mapping, which the agent file must hold.
 */
const interfaceFieldDiagnostics = (scope: AgentScope, json: Schema.JsonObject): readonly Diagnostic[] => {
  const iface = fieldOf(json, 'interface');

  if (Option.isNone(iface)) {
    return [failure('skill_agent_interface_missing', scope.file, `${AGENT_FILE} must hold an interface mapping`)];
  }

  if (!isJsonObject(iface.value)) {
    return [failure('skill_agent_interface_wrong_type', scope.file, 'interface must be a YAML mapping')];
  }

  return interfaceDiagnostics(scope, iface.value);
};

/**
 * Whether an optional value is absent or passes a check.
 */
const absentOr = (value: Option.Option<Schema.Json>, check: Predicate.Predicate<Schema.Json>) => {
  return Option.isNone(value) || check(value.value);
};

/**
 * Whether a policy's `products` is a list of CHAT and CODEX, where it is given.
 */
const validProducts = (policy: Schema.JsonObject) => {
  return absentOr(fieldOf(policy, 'products'), (products) => {
    return (
      isJsonArray(products) &&
      Array.every(products, (product) => {
        return Array.contains(PRODUCTS, product);
      })
    );
  });
};

/**
 * Whether a policy holds no keys but its two.
 */
const knownPolicyKeys = (policy: Schema.JsonObject) => {
  return pipe(Record.keys<string, Schema.Json>(policy), Array.difference(POLICY_KEYS), Array.isReadonlyArrayEmpty);
};

/**
 * Whether a policy's `allow_implicit_invocation` is a boolean, where it is given.
 */
const validInvocation = (policy: Schema.JsonObject) => {
  return absentOr(fieldOf(policy, 'allow_implicit_invocation'), Predicate.isBoolean);
};

/**
 * Whether a policy holds only its two keys, with a list of products and a boolean implicit invocation.
 */
const validPolicy = pipe(knownPolicyKeys, Predicate.and(validProducts), Predicate.and(validInvocation));

/**
 * The problems of the optional `policy` mapping.
 */
const policyDiagnostics = (scope: AgentScope, json: Schema.JsonObject): readonly Diagnostic[] => {
  const policy = fieldOf(json, 'policy');

  if (Option.isNone(policy)) {
    return [];
  }

  if (!isJsonObject(policy.value)) {
    return [failure('skill_agent_policy_wrong_type', scope.file, 'policy must be a YAML mapping')];
  }

  if (validPolicy(policy.value)) {
    return [];
  }

  return [failure('skill_agent_allow_implicit_invocation_wrong_type', scope.file, 'policy may hold only products (CHAT, CODEX or both) and allow_implicit_invocation (true or false)')];
};

/**
 * The problems of the optional `dependencies` mapping, which supports only `tools`.
 */
const dependencyDiagnostics = (scope: AgentScope, json: Schema.JsonObject): readonly Diagnostic[] => {
  const dependencies = fieldOf(json, 'dependencies');

  if (Option.isNone(dependencies)) {
    return [];
  }

  if (!isJsonObject(dependencies.value)) {
    return [failure('skill_agent_dependencies_wrong_type', scope.file, 'dependencies must be a YAML mapping')];
  }

  return pipe(
    Record.keys<string, Schema.Json>(dependencies.value),
    Array.difference(DEPENDENCY_KEYS),
    Array.map((key) => {
      return failure('skill_agent_dependency_unsupported', scope.file, `dependencies.${key} is not supported; only dependencies.tools is`);
    }),
  );
};

/**
 * Checks a skill's `agents/openai.yaml`, where it has one: its interface, policy and dependencies.
 */
export const agentDiagnostics = (scope: AgentScope): readonly Diagnostic[] => {
  if (Option.isNone(entryAt(scope.snapshot, scope.file))) {
    return [];
  }

  return Result.match(requireAgentMapping(scope), {
    onFailure: Array.of,
    onSuccess: (json) => {
      return [...interfaceFieldDiagnostics(scope, json), ...policyDiagnostics(scope, json), ...dependencyDiagnostics(scope, json)];
    },
  });
};

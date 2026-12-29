# workspace-checks

The terms of workspace-checks, the kit that keeps an npm-workspaces monorepo honest as a whole: the package (`projects/workspace-checks/packages/workspace-checks`, `@microeinhundert/workspace-checks`) and the repositories it checks. Its words are the harness kit's wherever the two name the same idea.

## Language

### Checking

**Check**:
One rule a repository is held to, judged over the whole repository at once, which reports every **Violation** it finds.
_Avoid_: Rule, lint, test, policy
_In the docs_: with a capital

It is what a Policy is to the harness kit.

**Violation**:
One thing a **Check** found wrong: where it is, what is wrong and the fix.
_Avoid_: Error, issue, problem

Where it is, is its **Subject**. It is what a refusing Decision is to the harness kit.

**Subject**:
What names a **Violation** in the **Baseline**: short and stable across unrelated edits, so a known Violation keeps its record while the file around it changes.
_Avoid_: Key, message, id
_In the docs_: left out

**Baseline**:
The record of the **Violations** a repository knows it has, by **Entry**, kept in the repository it checks. A run fails on a Violation the Baseline does not hold, and on a Baseline that no longer matches what the Checks find.
_Avoid_: Allow-list, ignore file, snapshot, known issues

### Configuration

**Entry**:
One place in a configuration that asks for a **Check** by naming its **Constructor**, with its id and options.
_Avoid_: Rule entry, check config, setting

**Constructor**:
What turns an **Entry**'s options into a **Check**. The built-in ones ship with the kit, and a repository writes its own to check its own conventions.
_Avoid_: Factory, plugin, check type

**Central configuration**:
A configuration another repository's configuration extends, which the extending one may only tighten, never loosen.
_Avoid_: Base config, preset, parent config

**Layout**:
The configuration's description of where a repository's workspaces sit: the shared ones, the projects' folder and what each project holds.
_Avoid_: Structure, workspace list, monorepo shape
_In the docs_: left out

**Name lists**:
The names a configuration gives the text Checks: the **Consumption points** of each project, the **Retired names** and the repository's own name with the places it may appear.
_Avoid_: Allow-lists, exceptions
_In the docs_: left out

**Consumption point**:
A file outside a project's folder that the configuration lets name the project, each with its reason.
_Avoid_: Exception, allowed mention

The repository's glossary says which files qualify in this repository.

**Retired name**:
A name a repository no longer uses, which may appear only where the configuration allows it.
_Avoid_: Old name, deprecated name, banned word

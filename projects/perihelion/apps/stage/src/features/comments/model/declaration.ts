import type { Option } from 'effect';

import type { Head } from '#src/features/comments/model/declaration-head.ts';
import type { CodeToken, SourceText } from '#src/features/comments/model/source-text.ts';

/**
 * A type whose members are declared in it, or a specification between its macros.
 */
export interface OwnerType {
  readonly name: string;
  /**
   * The offset of the declaration's first character, which tells two types of one name apart.
   */
  readonly start: number;
}

/**
 * A declaration that needs a doc comment of its own.
 */
export interface Declaration {
  /**
   * The first token of the declaration, a macro or attribute above it included: its doc comment stands before it.
   */
  readonly first: CodeToken;
  /**
   * The last token of the declaration before its body or value.
   */
  readonly last: CodeToken;
  readonly name: string;
  readonly owner: Option.Option<OwnerType>;
}

/**
 * A stretch of a file's text, by the offsets it starts at and ends before.
 */
export interface TextRange {
  readonly end: number;
  readonly start: number;
}

/**
 * What a file declares, and the stretches of it that are code to run: the bodies of its functions and the values of its
 * variables.
 */
export interface Outline {
  readonly bodies: readonly TextRange[];
  readonly declarations: readonly Declaration[];
  /**
   * The lines of the blocks nested too deep to read, whose declarations are not among these.
   */
  readonly unread: readonly number[];
}

/**
 * What the declarations of a stretch of code are declared in.
 */
export interface Scope {
  /**
   * Whether nothing outside the file sees what it declares, or it is a type: a definition in it declares its name too,
   * where a definition in a named namespace of a `.cpp` defines what a header declares.
   */
  readonly isOwn: boolean;
  readonly owner: Option.Option<OwnerType>;
  readonly path: string;
}

/**
 * What tells the declaration of a function from its definition further down in the same file.
 */
interface Signature {
  readonly hasBody: boolean;
  /**
   * The function's scope, name and number of parameters.
   */
  readonly key: string;
}

/**
 * A declaration found, with its signature where it is a function outside a type.
 */
export interface Found extends Declaration {
  readonly signature: Option.Option<Signature>;
}

/**
 * One statement of a scope read: what it declares, the code it runs, and the index of the token after it.
 */
export interface Statement {
  readonly bodies: readonly TextRange[];
  readonly found: readonly Found[];
  readonly next: number;
  readonly unread: readonly number[];
}

/**
 * Where a declaration under reading starts and where its body or value does, and the scope it stands in.
 */
export interface DeclarationPlace {
  readonly first: CodeToken;
  readonly last: CodeToken;
  readonly scope: Scope;
}

/**
 * A declaration under reading, with its head.
 */
export interface Reading extends DeclarationPlace {
  readonly head: Head;
}

/**
 * A block of declarations: the scope it opens, its first token's line, and the indexes its statements stand between.
 */
interface Block {
  readonly from: number;
  readonly line: number;
  readonly scope: Scope;
  readonly to: number;
}

/**
 * The reading of a file: its text, and the reader of the statements of a block inside the one under way, which the
 * readers of namespaces and types call.
 */
export interface Walk {
  readonly readBlock: (block: Block) => Statement;
  readonly source: SourceText;
}

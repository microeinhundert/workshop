import { Context } from 'effect';

/**
 * The path of a folder.
 */
type FolderPath = string;

/**
 * The folder one product's Versions are kept in, with the archives they come in. Each installation has its own.
 */
export class LibraryFolder extends Context.Service<LibraryFolder, FolderPath>()('@microeinhundert/updates/features/install/model/library-folder/LibraryFolder') {}

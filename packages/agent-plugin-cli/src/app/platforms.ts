import { chatgptPlatform } from '#src/features/chatgpt/model/chatgpt-platform.ts';
import { claudePlatform } from '#src/features/claude/model/claude-platform.ts';
import type { Platform } from '#src/features/plugin/model/platform.ts';

/**
 * Every platform the commands check and stage plugins for, in the order their markers are listed.
 */
export const PLATFORMS: readonly Platform[] = [chatgptPlatform, claudePlatform];

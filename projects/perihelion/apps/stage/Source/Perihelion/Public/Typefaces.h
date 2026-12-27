#pragma once

#include "CoreMinimal.h"

/**
 * The typefaces of the name on the LED wall in the opening (`projects/perihelion/docs/design-sheet.md`, decision 26,
 * which holds the licence of each).
 */
namespace Perihelion::Typefaces
{
	/**
	 * A typeface the Generator brings in from its file, so a packaged stage carries it.
	 */
	struct FTypeface
	{
		/**
		 * The name of its asset (`StageAssets::TypefacePath`).
		 */
		const TCHAR* Name = TEXT("");

		/**
		 * Its file: below the stage's own folder, or below the engine's content for one that the engine ships.
		 */
		const TCHAR* File = TEXT("");

		/**
		 * Whether the engine ships it.
		 */
		bool bIsEngines = false;
	};

	/**
	 * The typefaces, the one that sets the name first. Each after it sets the letters that none before it has: Greek,
	 * Arabic, Thai, and last Chinese, Japanese and Korean.
	 */
	inline constexpr FTypeface All[] = {
		{.Name = TEXT("FF_OswaldBold"), .File = TEXT("Fonts/Oswald-Bold.ttf")},
		{.Name = TEXT("FF_RobotoBoldCondensed"), .File = TEXT("Slate/Fonts/Roboto-BoldCondensed.ttf"), .bIsEngines = true},
		{.Name = TEXT("FF_NotoNaskhArabicUI"), .File = TEXT("Slate/Fonts/NotoNaskhArabicUI-Regular.ttf"), .bIsEngines = true},
		{.Name = TEXT("FF_NotoSansThai"), .File = TEXT("Slate/Fonts/NotoSansThai-Regular.ttf"), .bIsEngines = true},
		{.Name = TEXT("FF_DroidSansFallback"), .File = TEXT("Slate/Fonts/DroidSansFallback.ttf"), .bIsEngines = true},
	};
}

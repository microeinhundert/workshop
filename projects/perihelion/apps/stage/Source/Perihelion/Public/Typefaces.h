#pragma once

#include "CoreMinimal.h"

/**
 * The typefaces of the name on the LED wall in the opening
 * (`projects/perihelion/docs/design-sheet.md`, decision 26, which holds the licence of each).
 */
namespace Perihelion::Typefaces
{
	/**
	 * A setting of one axis of a variable typeface.
	 */
	struct FAxis
	{
		/**
		 * The axis, as the typeface's file names it; nothing for none.
		 */
		char Tag[5] = "";

		/**
		 * The value, in the axis's own unit.
		 */
		double Value = 0.0;
	};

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

		/**
		 * What its axes are set to, where it is a variable one.
		 */
		FAxis Axes[3] = {};

		/**
		 * How much further apart than its own spacing its letters stand, ems. Only for
		 * one whose scripts do not join their letters.
		 */
		double Tracking = 0.0;

		/**
		 * The least that stands clear between the ink of two neighbouring letters, ems: where
		 * their spacing brings them closer they move apart. None for one whose scripts join them.
		 */
		double Clear = 0.0;
	};

	/**
	 * What stands clear between two letters on the wall: over a pixel of it in the longest names, and four in a word.
	 */
	inline constexpr double ClearOnTheWall = 0.06;

	/**
	 * The typefaces, the one that sets the name first: the Launcher's own, extra bold and as wide as it
	 * goes, so that the two show an artist's name in the same letters. Each after it sets the letters
	 * that none before it has: old Cyrillic ones, Arabic, Thai, and last Chinese, Japanese and Korean.
	 */
	inline constexpr FTypeface All[] = {
		{.Name = TEXT("FF_RobotoFlex"), .File = TEXT("../../packages/typeface/src/app/fonts/RobotoFlex.ttf"), .Axes = {{"wght", 800.0}, {"wdth", 151.0}, {"opsz", 144.0}}, .Clear = ClearOnTheWall},
		{.Name = TEXT("FF_RobotoBoldCondensed"), .File = TEXT("Slate/Fonts/Roboto-BoldCondensed.ttf"), .bIsEngines = true, .Clear = ClearOnTheWall},
		{.Name = TEXT("FF_NotoNaskhArabicUI"), .File = TEXT("Slate/Fonts/NotoNaskhArabicUI-Regular.ttf"), .bIsEngines = true},
		{.Name = TEXT("FF_NotoSansThai"), .File = TEXT("Slate/Fonts/NotoSansThai-Regular.ttf"), .bIsEngines = true},
		{.Name = TEXT("FF_DroidSansFallback"), .File = TEXT("Slate/Fonts/DroidSansFallback.ttf"), .bIsEngines = true},
	};
}

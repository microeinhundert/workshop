#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

/**
 * The score's colours, as the design sheet gives them in sRGB hex (`projects/perihelion/docs/rebuild-plan.md`), made
 * linear once here.
 */
namespace Perihelion::ScoreColors
{
	/**
	 * A linear colour from an sRGB `0xRRGGBB`.
	 */
	inline FLinearColor FromHex(const uint32 Hex)
	{
		return FLinearColor::FromSRGBColor(FColor(Hex >> 16 & 255, Hex >> 8 & 255, Hex & 255));
	}

	/**
	 * Each act's key colour: sky blue, aqua, vermilion, amber, orange and rose.
	 */
	inline constexpr uint32 Primary[ActCount] = {0x4abaff, 0x24eece, 0xff3f19, 0xffb054, 0xff9f48, 0xff65cf};

	/**
	 * Each act's accent colour: violet, cobalt, crimson, scarlet, lavender and purple.
	 */
	inline constexpr uint32 Secondary[ActCount] = {0x6a22ff, 0x1252cd, 0xb4043e, 0xf21b45, 0x9056fa, 0xb63bff};

	/**
	 * The solo set's key colour, a violet.
	 */
	inline constexpr uint32 SoloPrimary = 0xb048ff;

	/**
	 * The solo set's accent colour, an indigo.
	 */
	inline constexpr uint32 SoloSecondary = 0x4822ae;

	/**
	 * The violet of the rails' centre washes in acts 0 and 1 and of the flown washes in act 4.
	 */
	inline constexpr uint32 WashViolet = 0x9940ff;

	/**
	 * The colour of the low pair's and the gap columns' lasers in act 0; the wing and the upper pair play the act's key
	 * colour in every act.
	 */
	inline constexpr uint32 LaserGreen = 0x00ffac;

	/**
	 * The colour of the low pair's and the gap columns' lasers in act 2.
	 */
	inline constexpr uint32 LaserRed = 0xff1221;

	/**
	 * The colour of the low pair's and the gap columns' lasers in the other acts.
	 */
	inline constexpr uint32 LaserOrange = 0xff8709;
}

#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

/**
 * The score's colours, as the design sheet gives them in sRGB hex (the reference study `reference/Perihelion.html`),
 * made linear once here.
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
	 * The solo set's key and accent colours.
	 */
	inline constexpr uint32 SoloPrimary = 0xb048ff;
	inline constexpr uint32 SoloSecondary = 0x4822ae;

	/**
	 * The violet of the rails' centre washes in acts 0 and 1 and of the flown washes in act 4.
	 */
	inline constexpr uint32 WashViolet = 0x9940ff;

	/**
	 * The lasers' colour in act 0 (green), act 2 (red) and the others (orange), of the low pair and the gap columns;
	 * the wing and the upper pair play the act's key colour.
	 */
	inline constexpr uint32 LaserGreen = 0x00ffac;
	inline constexpr uint32 LaserRed = 0xff1221;
	inline constexpr uint32 LaserOrange = 0xff8709;
}

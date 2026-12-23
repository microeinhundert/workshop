#pragma once

#include "CoreMinimal.h"

#include "Surfaces/TextureBaker.h"

/**
 * The textures the crowd's people are drawn with, each baked by the `Crowd` step.
 */
namespace Perihelion::PeopleTextures
{
	/**
	 * Four columns of strands for the hair's cards, root at the top: red where hair covers the card, green each
	 * strand's own shade, blue how far a strand lies under the others.
	 */
	inline constexpr const TCHAR* Strands = TEXT("T_HairStrands");

	/**
	 * How many columns of strands it holds, from the thickest lock to the thinnest.
	 */
	inline constexpr int32 StrandColumns = 4;

	/**
	 * The skin's pores and fine lines, as a relief.
	 */
	inline constexpr const TCHAR* PoresRelief = TEXT("T_SkinPores_N");

	/**
	 * The pores' tile, metres.
	 */
	inline constexpr double PoresMetres = 0.048;

	/**
	 * How the skin's colour and its oil vary: red blotches of blood and pigment, green the grease, blue freckles.
	 */
	inline constexpr const TCHAR* Mottle = TEXT("T_SkinMottle");

	/**
	 * The mottle's tile, metres.
	 */
	inline constexpr double MottleMetres = 0.18;

	/**
	 * Every texture's pattern.
	 */
	TArray<FTexturePattern> Patterns();
}

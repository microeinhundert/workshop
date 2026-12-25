#pragma once

#include "RigLayout.h"
#include "VenueLayout.h"

/**
 * The one texture the screens' content is drawn into: every LED face has a rectangle of its own there, a texel to two
 * LEDs each way, so each face can show a picture of its own and nothing is drawn for the gaps between them.
 */
namespace Perihelion::ScreenAtlas
{
	/**
	 * The texture, a render target the Generator writes empty and the stage draws in every frame.
	 */
	inline constexpr const TCHAR* Texture = TEXT("RT_Screens");

	/**
	 * How many texels a tile of 22 LEDs takes each way.
	 */
	inline constexpr int32 TexelsPerTile = 11;

	/**
	 * How far a face's picture runs on past its edges, texels: so its mips take in none of a neighbour's, up to the
	 * fourth, whose texel spans as much.
	 */
	inline constexpr int32 Gutter = 8;

	/**
	 * The atlas's size, texels: a whole number of texels down to its fifth mip.
	 */
	inline const FIntPoint Size(1536, 672);

	/**
	 * One LED face.
	 */
	struct FFace
	{
		/**
		 * The face, in its carrier's frame.
		 */
		VenueLayout::FPanel Panel;

		/**
		 * What carries it.
		 */
		ECarrier Carrier = ECarrier::Fixed;

		/**
		 * Which of the carriers of its kind.
		 */
		int32 CarrierIndex = 0;

		/**
		 * Whether it faces the stage, as a flown batten's second face does.
		 */
		bool bIsBack = false;

		/**
		 * The texel at the top left of its picture, seen from in front of it.
		 */
		FIntPoint Corner = FIntPoint::ZeroValue;

		/**
		 * Its picture's size, texels, without the gutter.
		 */
		FIntPoint Texels = FIntPoint::ZeroValue;
	};

	/**
	 * Every LED face: the wall, the wings as `VenueLayout::Wings` has them, the booth's front, the rails, and the flown
	 * battens, each its front and then its back.
	 */
	PERIHELION_API TConstArrayView<FFace> Faces();

	/**
	 * The texture coordinates at the top left of a face's picture and at its bottom right.
	 */
	PERIHELION_API FBox2D Coordinates(const FFace& Face);

	/**
	 * How far a carrier's faces lie from those of the first of its kind, texture coordinates: the carriers of a kind
	 * share one mesh, which holds the first's.
	 */
	PERIHELION_API FVector2D CarrierOffset(ECarrier Carrier, int32 CarrierIndex);
}

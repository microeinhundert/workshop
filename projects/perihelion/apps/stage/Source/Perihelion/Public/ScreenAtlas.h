#pragma once

#include "RigLayout.h"
#include "VenueLayout.h"

/**
 * How the texture is laid out: the shaders' own file, so C++ and HLSL read the same numbers.
 */
namespace Perihelion::ScreenAtlasLayout
{
#include "StageScreenAtlasLayout.ush"
}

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
	 * How far a face's picture runs on past its edges, texels.
	 */
	inline constexpr int32 Gutter = ScreenAtlasLayout::ScreenAtlasGutter;

	/**
	 * The atlas's size, texels.
	 */
	inline const FIntPoint Size(ScreenAtlasLayout::ScreenAtlasTexels[0], ScreenAtlasLayout::ScreenAtlasTexels[1]);

	/**
	 * The first of the two custom primitive data floats in which a carrier's screen holds its `CarrierOffset`, which
	 * the LED material adds to the mesh's own coordinates.
	 */
	inline constexpr int32 CarrierOffsetData = 0;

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
	 * The texture coordinates of a place on a face, metres across and up from its middle.
	 */
	PERIHELION_API FVector2D CoordinatesAt(const FFace& Face, const FVector2D& Place);

	/**
	 * How far a carrier's faces lie from those of the first of its kind, texture coordinates: the carriers of a kind
	 * share one mesh, which holds the first's.
	 */
	PERIHELION_API FVector2D CarrierOffset(ECarrier Carrier, int32 CarrierIndex);
}

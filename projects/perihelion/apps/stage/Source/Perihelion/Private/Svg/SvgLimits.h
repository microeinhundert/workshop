#pragma once

#include "CoreMinimal.h"

/**
 * How much an SVG may hold. The first few bound the work a text can ask for before anything of it is drawn. What a
 * texel of the screens may read is bounded by its cost (`SvgCost.h`).
 */
namespace Perihelion::SvgLimits
{
	/**
	 * The longest text, characters.
	 */
	inline constexpr int32 Characters = 256 * 1024;

	/**
	 * How deep elements may stand in each other.
	 */
	inline constexpr int32 Depth = 32;

	/**
	 * The most elements.
	 */
	inline constexpr int32 Elements = 512;

	/**
	 * The most attributes of one element.
	 */
	inline constexpr int32 Attributes = 64;

	/**
	 * The most shapes that are painted.
	 */
	inline constexpr int32 Shapes = 256;

	/**
	 * The most segments its edges and lines are cut into.
	 */
	inline constexpr int32 Segments = 16384;

	/**
	 * The most segments one cell of its grid holds besides those it is drawn from, for an outline and the glow close by
	 * a line: of more it holds the nearest, whichever parts they belong to.
	 */
	inline constexpr int32 FarSegmentsInCell = 128;

	/**
	 * The most rounds it takes to be made (`SvgWork.h`): about a second on one core of an M2 Max.
	 */
	inline constexpr int64 Work = 400'000'000;

	/**
	 * How far from its middle a point of it may lie, in heights of half the view box.
	 */
	inline constexpr double Farthest = 4096.0;

	/**
	 * How many times as wide as high its view box may be, and as high as wide.
	 */
	inline constexpr double Aspect = 32.0;
}

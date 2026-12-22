#pragma once

#include "CoreMinimal.h"

/**
 * The light a fixture's optics scatter out of its beam, as the lens glass material (`EFinish::LensGlass`,
 * `Shaders/StageLens.ush`) reads it from the instance's custom data, which the fixture's lighting writes each frame it
 * changes: what a viewer outside the beam sees of a lit head. An instance that writes nothing (all zero) shows a dark
 * lens that still reflects the room.
 */
namespace Perihelion::LensLight
{
	/**
	 * The first of three custom floats: the scattered light over the front lens's area, lumens a square metre, as
	 * linear Rec. 709 RGB.
	 */
	inline constexpr int32 ScatteredIndex = 0;

	/**
	 * The fourth custom float: the sine of the beam's half angle, past which the scattered light falls off as the
	 * viewer moves away from the beam.
	 */
	inline constexpr int32 FieldSineIndex = 3;

	/**
	 * The fifth custom float: the share of the light that crosses a frost, 0 to 1, which spreads it over the whole
	 * front lens.
	 */
	inline constexpr int32 FrostIndex = 4;

	/**
	 * The custom floats the lens reads.
	 */
	inline constexpr int32 CustomDataCount = 5;
}

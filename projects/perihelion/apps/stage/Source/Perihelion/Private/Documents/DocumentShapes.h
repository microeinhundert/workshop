#pragma once

#include "Documents/DocumentShape.h"

/**
 * The two documents of a Track, field by field.
 */
namespace Perihelion::DocumentShapes
{
	/**
	 * The version of the music's format that the stage reads.
	 */
	inline constexpr int32 MusicVersion = 1;

	/**
	 * The version of the Score's format that the stage reads.
	 */
	inline constexpr int32 ScoreVersion = 1;

	/**
	 * What the music of a Track is.
	 */
	const DocumentShape::FHeld& Music();

	/**
	 * What a Score is.
	 */
	const DocumentShape::FHeld& Score();
}

#pragma once

#include "Containers/ArrayView.h"
#include "Templates/ValueOrError.h"

#include "Score/MeasuredMusic.h"
#include "Stage/Refusal.h"

/**
 * The document of a Track's music, as `projects/perihelion/packages/score/READING.md` has it read.
 */
namespace Perihelion::MusicReader
{
	/**
	 * The most bytes it has.
	 */
	inline constexpr int32 MostBytes = 4 * 1024 * 1024;

	/**
	 * The music a document holds, or why it is refused: it is taken whole or not at all.
	 */
	TValueOrError<FMeasuredMusic, FRefusal> Read(TConstArrayView<uint8> Bytes);
}

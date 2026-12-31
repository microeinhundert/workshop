#pragma once

#include "Containers/Array.h"
#include "Containers/ArrayView.h"
#include "Templates/ValueOrError.h"

#include "Clips/HeadLanes.h"
#include "Score/Music.h"
#include "Stage/ColorPresets.h"
#include "Stage/Refusal.h"

namespace Perihelion
{
	/**
	 * What the stage plays of a Score, made ready as it was read.
	 */
	struct FScoreDocument
	{
		/**
		 * Its Acts, as those who follow the music on their own hear them.
		 */
		TArray<FMusicAct> Acts;

		/**
		 * The palette of each Act, from its first beat on.
		 */
		TArray<FPaletteChange> Palettes;

		/**
		 * The colours it brings.
		 */
		FColorPresets Colors;

		/**
		 * Its Lanes that play heads, the lowest first: those of a group and those of Looks.
		 */
		TArray<FHeadLane> HeadLanes;
	};
}

/**
 * The document of a Score, as `projects/perihelion/packages/score/READING.md` has it read.
 */
namespace Perihelion::ScoreReader
{
	/**
	 * The most bytes it has.
	 */
	inline constexpr int32 MostBytes = 16 * 1024 * 1024;

	/**
	 * The Score a document holds for a Track, by the Track's ID, or why it is refused: it is taken whole or not at all.
	 */
	TValueOrError<FScoreDocument, FRefusal> Read(TConstArrayView<uint8> Bytes, const FString& Track);
}

#pragma once

#include "Containers/Array.h"
#include "Containers/ArrayView.h"
#include "Templates/SharedPointer.h"
#include "Templates/ValueOrError.h"

#include "Clips/EffectClip.h"
#include "Clips/HeadPart.h"
#include "Clips/LaserPart.h"
#include "Clips/PaletteChange.h"
#include "Clips/PixelTubePart.h"
#include "Clips/RigClip.h"
#include "Clips/ScreenClip.h"
#include "Clips/StrobePart.h"
#include "Clips/TrussPart.h"
#include "Score/MeasuredMusic.h"
#include "Score/Music.h"
#include "Score/ScoreOutline.h"
#include "Stage/ColorPresets.h"
#include "Stage/Refusal.h"
#include "Stage/ScreenDrawings.h"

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
		TArray<TRigLane<FHeadPart>> Heads;

		/**
		 * Those that play lasers.
		 */
		TArray<TRigLane<FLaserPart>> Lasers;

		/**
		 * Those that play Strobes.
		 */
		TArray<TRigLane<FStrobePart>> Strobes;

		/**
		 * Those that play Pixel lines.
		 */
		TArray<TRigLane<FPixelTubePart>> PixelTubes;

		/**
		 * Those that play rails or flown battens.
		 */
		TArray<TRigLane<FTrussPart>> Trusses;

		/**
		 * Those that play the Screens.
		 */
		TArray<FScreenLane> Screens;

		/**
		 * What its Lanes of the effects fire.
		 */
		FEffectClips Effects;

		/**
		 * The drawings it brings, which the pictures on those show by their names.
		 */
		FScreenDrawings Drawings;

		/**
		 * Which Clips it has.
		 */
		FScoreOutline Outline;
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

	struct FKeptScore;

	/**
	 * What was made ready of the last Score that was taken; null before one was.
	 */
	using FKept = TSharedPtr<const FKeptScore>;

	/**
	 * The Score a document holds for the music of a Track, or why it is refused: it is taken whole or not at all.
	 */
	TValueOrError<FScoreDocument, FRefusal> Read(TConstArrayView<uint8> Bytes, const FMeasuredMusic& Music);

	/**
	 * The same, as the next version of the last Score that was taken, whose place it takes where it is
	 * taken itself. A Clip that is written as it was, in a Lane that plays what its did, is taken over as
	 * it is, unless the presets, the drawings, the stored positions or the Looks beside it have changed.
	 */
	TValueOrError<FScoreDocument, FRefusal> Read(TConstArrayView<uint8> Bytes, const FMeasuredMusic& Music, FKept& Kept);
}

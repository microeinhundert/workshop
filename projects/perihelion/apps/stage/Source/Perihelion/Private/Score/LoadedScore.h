#pragma once

#include "CoreMinimal.h"

#include "Clips/ClipMusic.h"
#include "Clips/EffectLanes.h"
#include "Clips/HeadPart.h"
#include "Clips/LaserPart.h"
#include "Clips/PixelTubePart.h"
#include "Clips/RigLanes.h"
#include "Clips/ScreenLanes.h"
#include "Clips/StrobePart.h"
#include "Clips/TrussPart.h"
#include "Documents/ScoreReader.h"
#include "Score/MeasuredMusic.h"
#include "Score/Music.h"
#include "Score/ScoreSource.h"
#include "Stage/ScreenDrawings.h"

namespace Perihelion
{
	/**
	 * A Score that was read, over the music of its Track, as the desk plays it. It lies over darkness: what no
	 * Clip sets is at rest, but for the Key light, which stands on the performer the whole show through.
	 */
	class FLoadedScore final : public IScoreSource
	{
	public:
		/**
		 * The Score over the music it was read for.
		 */
		FLoadedScore(TSharedRef<const FMeasuredMusic> Measured, FScoreDocument Document);

		/**
		 * When the sound of its Track starts, seconds from its first beat, which an upbeat puts before the sound.
		 */
		double SoundStartsAt() const;

		/**
		 * Its Acts at the tempos of the music, as long as the sound.
		 */
		const FMusic& Music() const override;

		/**
		 * Has the rest of its clock, the colours of the Act and the effects follow a beat the Programmer
		 * holds, as its Clips do (`projects/perihelion/packages/score/SPECIFICATION.md`, **pure-moment**).
		 */
		void FollowBeat(FShowState& State) const override;

		/**
		 * What its Clips show on the lamps at the beat of the frame's clock.
		 */
		void Light(FShowFrame& Frame, TConstArrayView<TOptional<int32>> WaitingGobos) const override;

		/**
		 * What its Clips show on the screens at the beat of a clock, over black.
		 */
		TArray<FScreenUseDrawing> PicturesFrom(const FScreenState& Screens, const FShowClock& Clock) const override;

		/**
		 * The same as uses, which is all that they are.
		 */
		TOptional<TArray<FPlayedUse>> UsesAt(const FShowClock& Clock) const override;

		/**
		 * Where its Clips send the trusses at the beat of the frame's clock.
		 */
		void Hang(FShowFrame& Frame) const override;

	protected:
		/**
		 * Its clock, the colours of the Act it stands in, and the effects its Clips have fired.
		 */
		FShowState MakeState(double Seconds) const override;

	private:
		/**
		 * Says how long a beat of its spread lasts for each Strobe of the field at a beat. A row
		 * that is due after a change of tempo waits some of its beats at each (**beats**).
		 */
		void TimeSpreads(double Beat, TArrayView<FStrobeState> Field) const;

		/**
		 * Its music.
		 */
		FMusic Played;

		/**
		 * When the sound starts, seconds.
		 */
		double SoundStart;

		/**
		 * What its Clips play by.
		 */
		TSharedRef<const FClipMusic> ClipMusic;

		/**
		 * Its Lanes that play heads.
		 */
		TRigLanes<FHeadPart> Heads;

		/**
		 * Those that play lasers.
		 */
		TRigLanes<FLaserPart> Lasers;

		/**
		 * Those that play Strobes.
		 */
		TRigLanes<FStrobePart> Strobes;

		/**
		 * Those that play Pixel lines.
		 */
		TRigLanes<FPixelTubePart> PixelTubes;

		/**
		 * Those that play trusses.
		 */
		TRigLanes<FTrussPart> Trusses;

		/**
		 * Those that play the Screens.
		 */
		FScreenLanes Screens;

		/**
		 * Those that fire the effects.
		 */
		FEffectLanes Effects;

		/**
		 * The drawings that these show.
		 */
		FScreenDrawings Drawings;
	};
}

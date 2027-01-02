#pragma once

#include "CoreMinimal.h"

#include "Clips/ClipLight.h"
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
#include "Score/ScoreOutline.h"
#include "Score/ScoreSource.h"
#include "Stage/RoomLight.h"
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
		 * Which of its Clips have one of the room's lights brighten in a step of the show,
		 * and by how much each: a lamp by all of it, where several do so together. The
		 * light gave so much before the step and gives so much now; before the Score's start all is dark.
		 */
		TArray<FClipLight> Brightening(const FRoomLight& Light, int32 Step, double Before, double Now) const;

		/**
		 * The ID of a Clip, and where it stands.
		 */
		const FScoreClip& ClipAt(const FClipPlace& Place) const;

		/**
		 * The beats at which another version of it may show something else; none where it shows the same.
		 */
		TOptional<FBeatSpan> ChangesTo(const FLoadedScore& Next) const;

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

		/**
		 * It has nothing else.
		 */
		bool HasClips() const override;

	protected:
		/**
		 * Its clock, the colours of the Act it stands in, and the effects its Clips have fired.
		 */
		FShowState MakeState(double Seconds) const override;

	private:
		/**
		 * Says how long a beat of its spread lasts for a Strobe of the field at a beat. A row that
		 * is due after a change of tempo waits some of its beats at each (**beats**).
		 */
		void TimeSpread(double Beat, int32 Strobe, FStrobeState& State) const;

		/**
		 * Which Clips have a lamp brighten in a step, before which it gave a share of what it is asked for now.
		 */
		TArray<FClipPlace> BrighteningLamp(const FRoomLight& Light, int32 Step, double Gave) const;

		/**
		 * What the wall shows at a beat, on the mean.
		 */
		FLinearColor WallAt(double Beat) const;

		/**
		 * Which Clips have their pictures on a group of LED panels at a beat, and how bright each is there.
		 */
		TArray<FClipLight> PicturesOn(int32 Group, double Beat) const;

		/**
		 * The music as it was measured.
		 */
		TSharedRef<const FMeasuredMusic> Heard;

		/**
		 * Which Clips it has.
		 */
		FScoreOutline Outline;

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

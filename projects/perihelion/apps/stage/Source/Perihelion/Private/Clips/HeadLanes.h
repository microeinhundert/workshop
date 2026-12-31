#pragma once

#include <atomic>

#include "CoreMinimal.h"
#include "Templates/UniquePtr.h"

#include "Clips/PreparedHeads.h"
#include "Clips/Reaction.h"
#include "ShowFrame.h"
#include "Stage/ColorPresets.h"

namespace Perihelion
{
	class FMeasuredMusic;

	/**
	 * A Clip of a Lane that plays heads.
	 */
	struct FHeadClip
	{
		/**
		 * The beat it starts on.
		 */
		double StartBeat = 0.0;

		/**
		 * How long it is, beats.
		 */
		double LengthBeats = 0.0;

		/**
		 * How long it fades in, beats.
		 */
		double FadeInBeats = 0.0;

		/**
		 * How long it fades out, beats.
		 */
		double FadeOutBeats = 0.0;

		/**
		 * How far its clock has run as it starts, beats.
		 */
		double OffsetBeats = 0.0;

		/**
		 * How it answers the music.
		 */
		FReaction Reaction;

		/**
		 * What it sets.
		 */
		TSharedPtr<const FPreparedHeads> Heads;
	};

	/**
	 * A Lane that plays heads: its Clips in the order of time, none over another.
	 */
	using FHeadLane = TArray<FHeadClip>;

	/**
	 * A palette and the beat it applies from.
	 */
	struct FPaletteChange
	{
		/**
		 * The beat.
		 */
		double Beat = 0.0;

		/**
		 * The palette.
		 */
		FShowPalette Palette;
	};

	/**
	 * What the Clips of some Lanes show on the heads of the rig at any beat, as
	 * `projects/perihelion/packages/score/SPECIFICATION.md` says it, whose rules the words in bold name. It knows
	 * beats and what was measured of a music, and neither a show nor its Track. The answer to a beat depends on
	 * the beat alone (**pure-moment**), so a jump needs no run-up, and several threads may ask at once.
	 */
	class FHeadLanes
	{
	public:
		/**
		 * The Lanes, the lowest first, over a music, with the colours they name and
		 * the palettes, the first from beat 0 and each after the one before it.
		 */
		FHeadLanes(TSharedRef<const FMeasuredMusic> InMusic, FColorPresets InColors, TArray<FPaletteChange> InPalettes, TArray<FHeadLane> InLanes);

		/**
		 * What every head shows at a beat, by its place in the rig (**order**).
		 */
		TStaticArray<FFixtureState, FixtureCount> At(double Beat) const;

		/**
		 * The palette at a beat.
		 */
		const FShowPalette& PaletteAt(double Beat) const;

	private:
		/**
		 * A Clip as it stands in its Lane.
		 */
		struct FStanding
		{
			/**
			 * The Clip.
			 */
			FHeadClip Clip;

			/**
			 * The beat it ends on: that of the next one's start where the two are one (**one-beat**).
			 */
			double EndBeat = 0.0;

			/**
			 * Whether the Clip before it plays on past its end while this one fades in (**fade-from-clip-before**).
			 */
			bool bFadesFromBefore = false;

			/**
			 * The place of what is known of it on the first head of the rig (`Facts`).
			 */
			int32 FirstFact = 0;
		};

		/**
		 * A stretch of beats.
		 */
		struct FStretch
		{
			/**
			 * The first beat of it.
			 */
			double Start = 0.0;

			/**
			 * The first beat after it.
			 */
			double End = 0.0;
		};

		/**
		 * What of a Clip on a head hangs on what is below it at one beat of its own, and so is the same whenever it is
		 * asked: it is worked out as a beat first needs it, and remembered.
		 */
		enum class EFact : uint8
		{
			/**
			 * Whether the head has light as the Clip starts, from the Clip before or from below (**dark-below**).
			 */
			ComesFromLight,

			/**
			 * Whether the Clip before leaves the head to go out as it was playing (**light-left-behind**).
			 */
			IsLeftBehind,

			/**
			 * Whether what is below has light as the Clip ends (**dark-below**).
			 */
			GoesToLight,
		};

		/**
		 * What of a head is asked for.
		 */
		enum class EAsked : uint8
		{
			/**
			 * All of it.
			 */
			Everything,

			/**
			 * Its light, which fades the same whatever the facts are. So a fact, which hangs on
			 * light alone, never asks for another: one beat would lead on through the whole Score.
			 */
			LightAlone,
		};

		class FMoment;
		class FMoments;

		/**
		 * The Clips of a Lane as they stand in it, the first of them being the one of a number among all Clips.
		 */
		static TArray<FStanding> Stood(FHeadLane&& Clips, int32 FirstClip);

		/**
		 * Notes on each head of a Lane that the Lane has a Clip on it, and when one lights it.
		 */
		void NoteHeadsOf(int32 Lane);

		/**
		 * Puts stretches in the order of time, and makes those one that have no gap between them.
		 */
		static void Join(TArray<FStretch>& Stretches);

		/**
		 * What a head shows at a beat by the Lanes before one.
		 */
		FFixtureState Below(EAsked Asked, int32 Id, int32 Lane, FMoment& Moment, FMoments& Moments) const;

		/**
		 * Lays what a Lane shows on a head over what is below it.
		 */
		void LayLane(EAsked Asked, int32 Id, int32 Lane, FMoment& Moment, FMoments& Moments, FFixtureState& State) const;

		/**
		 * A fact of a Clip of a Lane on a head.
		 */
		bool IsFact(EFact Fact, int32 Id, int32 Lane, int32 Clip, FMoments& Moments) const;

		/**
		 * Works out a fact.
		 */
		bool FindOut(EFact Fact, int32 Id, int32 Lane, int32 Clip, FMoments& Moments) const;

		/**
		 * The beat whose place a head that no Clip lights waits in for the Clip
		 * that does next; none while one lights it, and after the last (**mark**).
		 */
		TOptional<double> MarkOf(int32 Id, double Beat) const;

		/**
		 * The music.
		 */
		TSharedRef<const FMeasuredMusic> Music;

		/**
		 * The colours that the Clips name.
		 */
		FColorPresets Colors;

		/**
		 * The palettes.
		 */
		TArray<FPaletteChange> Palettes;

		/**
		 * The Lanes.
		 */
		TArray<TArray<FStanding>> Lanes;

		/**
		 * The Lanes that have a Clip on each head, the lowest first.
		 */
		TStaticArray<TArray<int32>, FixtureCount> LanesOf;

		/**
		 * When some Clip lights each head, in the order of time, with a gap between any two.
		 */
		TStaticArray<TArray<FStretch>, FixtureCount> Lit;

		/**
		 * What is known of the facts of each Clip on each head, a byte for all three: two bits for each, 0 as long
		 * as it was not asked for. Threads that ask for one at once work out the same, so either may write it.
		 */
		TUniquePtr<std::atomic<uint8>[]> Facts;
	};
}

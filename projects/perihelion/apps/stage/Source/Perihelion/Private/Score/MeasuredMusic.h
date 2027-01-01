#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#include "Score/Music.h"

namespace Perihelion
{
	/**
	 * What a sound of the music is that the lights may answer.
	 */
	enum class EOnset : uint8
	{
		/**
		 * The bass drum.
		 */
		Kick,

		/**
		 * The snare drum.
		 */
		Snare,

		/**
		 * The cymbals.
		 */
		Hat,

		/**
		 * Anything else that starts at once.
		 */
		Other,
	};

	/**
	 * How many kinds of them there are.
	 */
	inline constexpr int32 OnsetKinds = 4;

	/**
	 * A beat of the show and the second of the sound it falls at.
	 */
	struct FGridAnchor
	{
		/**
		 * The beat, counted from the show's start.
		 */
		double Beat = 0.0;

		/**
		 * The second, counted from the start of the sound.
		 */
		double Seconds = 0.0;
	};

	/**
	 * A sound as the music was measured to have it.
	 */
	struct FMeasuredOnset
	{
		/**
		 * What it is.
		 */
		EOnset Kind = EOnset::Kick;

		/**
		 * When it starts, seconds of the sound.
		 */
		double Seconds = 0.0;

		/**
		 * How strong it is, 0 to 1.
		 */
		double Strength = 0.0;
	};

	/**
	 * What was measured of a Track's music: where its beats fall in the sound, what strikes in it and how much
	 * energy it has. What the numbers mean is `projects/perihelion/packages/score/SPECIFICATION.md`'s to say,
	 * whose rules the words in bold name. It never changes once it is made, so several threads may ask it at once.
	 */
	class FMeasuredMusic
	{
	public:
		/**
		 * What it is made of, as `MusicReader` found it to fit together.
		 */
		struct FMeasured
		{
			/**
			 * The ID of the Track.
			 */
			FString Track;

			/**
			 * How long the sound is, seconds.
			 */
			double LengthSeconds = 0.0;

			/**
			 * The anchors of its beats, in their order; one at least, the first at beat 0.
			 */
			TArray<FGridAnchor> Anchors;

			/**
			 * The tempo from the last anchor on, beats a minute.
			 */
			double Tempo = 0.0;

			/**
			 * What strikes in it, in the order of time.
			 */
			TArray<FMeasuredOnset> Onsets;

			/**
			 * Its energy, 0 to 1, evenly from the start of the sound to its end; two values at least.
			 */
			TArray<double> Energy;
		};

		/**
		 * The music that was measured so.
		 */
		explicit FMeasuredMusic(FMeasured InMeasured);

		/**
		 * The ID of the Track it is the music of.
		 */
		const FString& Track() const;

		/**
		 * The second of the sound a beat falls at, below 0 before it starts (**grid**).
		 */
		double TrackSecondsAt(double Beat) const;

		/**
		 * How long a beat lasts at a beat, seconds.
		 */
		double BeatSecondsAt(double Beat) const;

		/**
		 * The tempos the anchors give, for the music of a show.
		 */
		TArray<FTempoChange> Tempos() const;

		/**
		 * How long a show over it plays, seconds: the sound, and what of the show comes before it (**show-end**).
		 */
		double ShowSeconds() const;

		/**
		 * How strongly the sounds of a kind light what each of them makes ring out over so many beats, at a beat of
		 * something that ends on another: 0 to 1 (**strike**, **strike-without-onset**).
		 */
		double StrikeAt(EOnset Kind, double RingBeats, double EndBeat, double Beat) const;

		/**
		 * How many sounds of a kind there were up to a beat since a clock began on another (**step**).
		 */
		int32 StepsAt(EOnset Kind, double ClockStart, double Beat) const;

		/**
		 * The energy at a beat, 0 to 1 (**energy**).
		 */
		double EnergyAt(double Beat) const;

	private:
		/**
		 * One sound of a kind.
		 */
		struct FStroke
		{
			/**
			 * When it starts, seconds of the sound.
			 */
			double Seconds = 0.0;

			/**
			 * The beat it falls on (**onset-beat**).
			 */
			double Beat = 0.0;

			/**
			 * How strong it is, 0 to 1.
			 */
			double Strength = 0.0;
		};

		/**
		 * The sounds of a kind, in the order of time.
		 */
		TConstArrayView<FStroke> StrokesOf(EOnset Kind) const;

		/**
		 * The anchor a beat counts from: the last before it, or the first.
		 */
		int32 AnchorAt(double Beat) const;

		/**
		 * How long a beat takes from an anchor on, seconds.
		 */
		double BeatSecondsFrom(int32 Anchor) const;

		/**
		 * What was measured.
		 */
		FMeasured Measured;

		/**
		 * The sounds of each kind.
		 */
		TStaticArray<TArray<FStroke>, OnsetKinds> Strokes;
	};
}

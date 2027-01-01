#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "HallSound/FileFetch.h"
#include "HallSound/ScoreLoader.h"
#include "HallSound/SoundWorker.h"
#include "PerihelionShowTrack.h"

namespace Perihelion
{
	/**
	 * What of a track decides where it lies in a show.
	 */
	struct FTrackMeasure
	{
		/**
		 * How long its sound is, seconds.
		 */
		double SoundSeconds = 0.0;

		/**
		 * When its sound starts, seconds from its score's first beat (`FTrackSound::StartsAt`).
		 */
		double StartsAt = 0.0;
	};

	/**
	 * Reads how long every track of a list is before the show takes it, and whether every score over them can be
	 * read: a show is refused whole while nothing of it plays yet, and not in the middle of an evening. Of a sound it
	 * fetches the head alone, which says its length; of the scores it makes one ready after the other and keeps none.
	 */
	class FShowMeasurer
	{
	public:
		/**
		 * The measures in the order of the list, or why there are none, by the first track that cannot be read.
		 */
		using FOutcome = TValueOrError<TArray<FTrackMeasure>, FString>;

		/**
		 * Begins to read a list, asking at a port of the loopback address.
		 */
		FShowMeasurer(TOptional<int32> Port, FSoundWorker Worker, TArray<FPerihelionShowTrack> InTracks);

		/**
		 * The outcome once all is read, or something cannot be; none before that. The stage asks every frame.
		 */
		TOptional<FOutcome> Take();

	private:
		/**
		 * The head of a sound that is being fetched.
		 */
		struct FHead
		{
			/**
			 * The fetch.
			 */
			FileFetch::FFetch Fetch;

			/**
			 * How long the sound is, seconds, or why that cannot be told; none until it has come.
			 */
			TSharedRef<TOptional<TValueOrError<double, FString>>> Seconds = MakeShared<TOptional<TValueOrError<double, FString>>>();
		};

		/**
		 * Which score lies over a track, by the IDs of its files.
		 */
		static FScoreIds IdsOf(const FPerihelionShowTrack& Track);

		/**
		 * An error at a place of the list.
		 */
		static FOutcome FailedAt(int32 Place, const FString& Why);

		/**
		 * The list.
		 */
		TArray<FPerihelionShowTrack> Tracks;

		/**
		 * The heads by the ID of their track, each once however often it is played.
		 */
		TMap<FString, FHead> Heads;

		/**
		 * What gets the scores.
		 */
		FScoreLoader Scores;

		/**
		 * The measures of the tracks before the one whose score is being read.
		 */
		TArray<FTrackMeasure> Measured;
	};
}

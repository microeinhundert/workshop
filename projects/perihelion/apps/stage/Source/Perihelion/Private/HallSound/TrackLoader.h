#pragma once

#include "CoreMinimal.h"

#include "HallSound/FileFetch.h"
#include "HallSound/ScoreLoader.h"
#include "HallSound/SoundClip.h"
#include "HallSound/SoundWorker.h"
#include "HallSound/TrackSound.h"
#include "PerihelionTrackLoad.h"
#include "PerihelionTrackState.h"

namespace Perihelion
{
	/**
	 * A track that is ready to be played.
	 */
	struct FTrack
	{
		/**
		 * How long the show to it lasts, seconds.
		 */
		double Seconds = 0.0;

		/**
		 * How long its sound is, seconds, to the frame of its file.
		 */
		double SoundSeconds = 0.0;

		/**
		 * Its sound.
		 */
		FTrackSound Sound;

		/**
		 * The Score the show plays over it; null for the built-in one.
		 */
		TSharedPtr<const FLoadedScore> Score;

		/**
		 * Whether two are the same.
		 */
		bool operator==(const FTrack& Other) const = default;
	};

	/**
	 * Loads tracks: fetches the sound of one by its ID, and the Score over it where one is named, and makes them
	 * ready, all or nothing, and keeps what the stage says of them. What plays goes on until the new one is there,
	 * and for good where that does not come. Another track or Score asked for, or none, takes the place of what was
	 * on its way. What is there already is not fetched again, so a changed Score comes in over the sound that plays.
	 *
	 * Nothing of a sound is read, converted or given back on the game thread: a
	 * quarter of an hour of it is 173 MB. The task works on what it holds alone, so
	 * it needs neither the loader nor a world, and stops once nobody waits for it.
	 */
	class FTrackLoader
	{
	public:
		/**
		 * The longest track, seconds.
		 */
		static constexpr double LongestSeconds = 900.0;

		/**
		 * How long a track's file may take to come, seconds. It lies on this machine, up to 350 MB of it.
		 */
		static constexpr float TimeoutSeconds = 60.0f;

		/**
		 * A loader that asks at a port of the loopback address;
		 * without one there is nobody to ask, and every track fails.
		 */
		explicit FTrackLoader(TOptional<int32> Port, FSoundWorker Worker = SoundWorkers::OnTasks());

		/**
		 * Lets go of what is on its way.
		 */
		~FTrackLoader();

		/**
		 * Not copied: it is the one who waits for its track.
		 */
		FTrackLoader(const FTrackLoader&) = delete;

		/**
		 * Not copied either.
		 */
		FTrackLoader& operator=(const FTrackLoader&) = delete;

		/**
		 * The address of a track's sound; none where the ID is none (`FileFetch::AddressOf`).
		 */
		static TOptional<FString> AddressOf(int32 Port, FStringView Id);

		/**
		 * Loads a track for an output of a rate, frames a second, or for its length alone where there is none, with
		 * the Score that is named and its music. Of what is loaded or on its way already, nothing is fetched again.
		 */
		void Load(const FPerihelionTrackLoad& Command, TOptional<int32> SampleRate);

		/**
		 * Lets go of the track that is loaded and of the one on its way. Whether one was loaded.
		 */
		bool Unload();

		/**
		 * The track that has become ready since this was last asked, or the loaded one with another
		 * Score, which is the loaded one from here on; none where none has. The stage asks every frame.
		 */
		TOptional<FTrack> Take();

		/**
		 * What the stage says of its track.
		 */
		const FPerihelionTrackState& State() const;

	private:
		struct FWork;

		/**
		 * A sound, by the ID of its track.
		 */
		struct FSound
		{
			/**
			 * The ID.
			 */
			FString Id;

			/**
			 * How long it lasts, seconds.
			 */
			double Seconds = 0.0;

			/**
			 * Its samples at the rate of the output; null where there is no output to hear it from.
			 */
			TSharedPtr<const FSoundClip> Clip;
		};

		/**
		 * A Score that has come and waits for the sound of its track.
		 */
		struct FCome
		{
			/**
			 * What it was asked for as.
			 */
			FScoreIds Ids;

			/**
			 * The Score.
			 */
			TSharedPtr<const FLoadedScore> Score;
		};

		/**
		 * Fetches the sound of a track, in place of the one on its way.
		 */
		void FetchSound(const FString& Id, TOptional<int32> SampleRate);

		/**
		 * Reads a file and brings its sound to a rate, where there is one, for who waits.
		 */
		static void Make(const TSharedRef<FWork>& Work, TArray<uint8>&& File, TOptional<int32> SampleRate);

		/**
		 * Takes the sound that has come, or fails with it what was asked for.
		 */
		void TakeSound();

		/**
		 * Takes the Score that has come. Where it is refused, what was asked for fails with it if it is the newest.
		 */
		void TakeScore();

		/**
		 * The sound of a track that is there; null where it is not.
		 */
		const FSound* SoundOf(const FString& Id) const;

		/**
		 * Has a track be the loaded one from here on, with the Score over it, or none.
		 */
		FTrack Land(const FScoreIds& Ids, TSharedPtr<const FLoadedScore> Score);

		/**
		 * Says why what was asked for last does not come, and lets go of it.
		 */
		void Fail(FString Why);

		/**
		 * Lets go of the sound that is on its way.
		 */
		void DropSound();

		/**
		 * Lets go of all that is on its way.
		 */
		void Drop();

		/**
		 * The port; none where nobody serves files to this stage.
		 */
		TOptional<int32> Port;

		/**
		 * What makes sounds ready.
		 */
		FSoundWorker Worker;

		/**
		 * What gets the Scores.
		 */
		FScoreLoader Scores;

		/**
		 * The fetch of the sound that is on its way.
		 */
		FileFetch::FFetch Asked;

		/**
		 * Where that sound goes once it is ready; null while none is on its way.
		 */
		TSharedPtr<FWork> Awaited;

		/**
		 * The ID of the track it is the sound of; empty while none is on its way.
		 */
		FString AwaitedId;

		/**
		 * The sound of the track that is loaded; none where none is.
		 */
		TOptional<FSound> Loaded;

		/**
		 * The sound that came for a track whose Score is still to come; none otherwise.
		 */
		TOptional<FSound> Ready;

		/**
		 * The Score that came for a track whose sound is still to come; none otherwise.
		 */
		TOptional<FCome> Come;

		/**
		 * What was asked for last and is not there yet; none while nothing is on its way.
		 */
		TOptional<FScoreIds> Wanted;

		/**
		 * What the stage says of its track.
		 */
		FPerihelionTrackState Said;
	};
}

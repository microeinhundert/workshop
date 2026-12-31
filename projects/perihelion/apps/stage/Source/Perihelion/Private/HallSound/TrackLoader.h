#pragma once

#include "CoreMinimal.h"

#include "HallSound/FileFetch.h"
#include "HallSound/SoundClip.h"
#include "HallSound/SoundWorker.h"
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
		 * How long its sound lasts, seconds.
		 */
		double Seconds = 0.0;

		/**
		 * Its sound at the rate of the output; null where there is no output to hear it from.
		 */
		TSharedPtr<const FSoundClip> Clip;
	};

	/**
	 * Loads tracks: fetches the sound of one by its ID and makes it ready, all or nothing, and keeps what the stage
	 * says of it. What plays goes on until the new track is there, and for good where that does not come. Another
	 * track asked for, or none, takes the place of the one that was on its way, and nothing of that comes after.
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
		 * Loads a track for an output of a rate, frames a second, or for its length alone where there is none. One that
		 * is loaded or on its way already is not fetched again: only the music that goes with it changes.
		 */
		void Load(const FPerihelionTrackLoad& Command, TOptional<int32> SampleRate);

		/**
		 * Lets go of the track that is loaded and of the one on its way. Whether one was loaded.
		 */
		bool Unload();

		/**
		 * The track that has become ready since this was last asked, which is the
		 * loaded one from here on; none where none has. The stage asks every frame.
		 */
		TOptional<FTrack> Take();

		/**
		 * What the stage says of its track.
		 */
		const FPerihelionTrackState& State() const;

	private:
		struct FWork;

		/**
		 * Reads a file and brings its sound to a rate, where there is one, for who waits.
		 */
		static void Make(const TSharedRef<FWork>& Work, TArray<uint8>&& File, TOptional<int32> SampleRate);

		/**
		 * Lets go of the track that is on its way.
		 */
		void Drop();

		/**
		 * The port; none where nobody serves files to this stage.
		 */
		TOptional<int32> Port;

		/**
		 * What makes tracks ready.
		 */
		FSoundWorker Worker;

		/**
		 * The fetch of the track that is on its way.
		 */
		FileFetch::FFetch Asked;

		/**
		 * Where that track goes once it is ready; null while none is on its way.
		 */
		TSharedPtr<FWork> Awaited;

		/**
		 * The music that was named with that track; empty where none was.
		 */
		FString AwaitedMusic;

		/**
		 * What the stage says of its track.
		 */
		FPerihelionTrackState Said;
	};
}

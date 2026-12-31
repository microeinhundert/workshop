#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "Documents/ScoreReader.h"
#include "HallSound/FileFetch.h"
#include "HallSound/SoundWorker.h"
#include "Score/LoadedScore.h"

namespace Perihelion
{
	/**
	 * Which Score is asked for, over which music of which Track, each by the ID of its file.
	 */
	struct FScoreIds
	{
		/**
		 * The Track.
		 */
		FString Track;

		/**
		 * Its music.
		 */
		FString Music;

		/**
		 * The Score.
		 */
		FString Score;

		/**
		 * Whether two name the same files.
		 */
		bool operator==(const FScoreIds& Other) const = default;
	};

	/**
	 * Gets the Score of a Track and the music it lies over: fetches the two documents by their IDs, reads them
	 * away from the game thread and makes one Score of them that is ready to be played, or says why there is none.
	 *
	 * One Score is made ready at a time, and the newest is next: one that has not begun as another is
	 * asked for is dropped, even while it is fetched, and the one that is being made still comes. So
	 * whoever drags a Clip sees it move, as long as they leave each Score the time of its fetch. What
	 * was made ready of the last Score is kept, and of the next only what differs is made ready.
	 */
	class FScoreLoader
	{
	public:
		/**
		 * How long a document may take to come, seconds. It lies on this machine.
		 */
		static constexpr float TimeoutSeconds = 10.0f;

		/**
		 * What asking for a Score has come to.
		 */
		struct FOutcome
		{
			/**
			 * What was asked for.
			 */
			FScoreIds Ids;

			/**
			 * The Score, or why there is none.
			 */
			TValueOrError<TSharedRef<const FLoadedScore>, FString> Score;
		};

		/**
		 * A loader that asks at a port of the loopback address;
		 * without one there is nobody to ask, and every Score fails.
		 */
		explicit FScoreLoader(TOptional<int32> Port, FSoundWorker Worker = SoundWorkers::OnTasks());

		/**
		 * Lets go of what is on its way.
		 */
		~FScoreLoader();

		/**
		 * Not copied: it is the one who waits for its Score.
		 */
		FScoreLoader(const FScoreLoader&) = delete;

		/**
		 * Not copied either.
		 */
		FScoreLoader& operator=(const FScoreLoader&) = delete;

		/**
		 * The address of a Track's music; none where the ID is none (`FileFetch::AddressOf`).
		 */
		static TOptional<FString> AddressOfMusic(int32 Port, FStringView Id);

		/**
		 * The address of a Score; none where the ID is none.
		 */
		static TOptional<FString> AddressOfScore(int32 Port, FStringView Id);

		/**
		 * Asks for a Score. The one that is on its way already is not asked for again.
		 */
		void Load(const FScoreIds& Ids);

		/**
		 * Lets go of every Score that is on its way.
		 */
		void Drop();

		/**
		 * What has come since this was last asked; none where nothing has. It also has the
		 * next Score be made ready once its files are there, so the stage asks every frame.
		 */
		TOptional<FOutcome> Take();

	private:
		struct FWork;

		struct FShelf;

		/**
		 * Has the newest Score be made ready where both its files are there and no other is being made.
		 */
		void MakeNext();

		/**
		 * Makes a Score ready of the bytes of its files.
		 */
		static TValueOrError<TSharedRef<const FLoadedScore>, FString> Make(FWork& Work, FShelf& Shelf);

		/**
		 * Fetches a file for a Score, which fails where that does not come.
		 */
		FileFetch::FFetch Fetch(const TOptional<FString>& Address, int32 MostBytes, TArray<uint8> FWork::* Bytes);

		/**
		 * The port; none where nobody serves files to this stage.
		 */
		TOptional<int32> Port;

		/**
		 * What makes Scores ready.
		 */
		FSoundWorker Worker;

		/**
		 * What was made ready before.
		 */
		TSharedRef<FShelf> Shelf;

		/**
		 * The music of the Score that came last, which is not fetched again; null before one came.
		 */
		TSharedPtr<const FMeasuredMusic> KnownMusic;

		/**
		 * Its ID.
		 */
		FString KnownMusicId;

		/**
		 * The Score that was asked for last; null while none is on its way.
		 */
		TSharedPtr<FWork> Newest;

		/**
		 * The one that is being made ready: the newest, or one before it; null while none is.
		 */
		TSharedPtr<FWork> Making;

		/**
		 * The fetch of the newest's music.
		 */
		FileFetch::FFetch MusicFetch;

		/**
		 * The fetch of the newest itself.
		 */
		FileFetch::FFetch ScoreFetch;
	};
}

#include "HallSound/ScoreLoader.h"

#include <atomic>

#include "Misc/ScopeLock.h"
#include "Tasks/Task.h"

#include "Documents/MusicReader.h"

namespace Perihelion
{
	/**
	 * A Score that is asked for, shared by who waits for it and who makes it ready.
	 */
	struct FScoreLoader::FWork
	{
		/**
		 * What was asked for.
		 */
		FScoreIds Ids;

		/**
		 * The music, where it was read before; null until the task that makes the Score has read it.
		 */
		TSharedPtr<const FMeasuredMusic> Music;

		/**
		 * The bytes of the music, where they were asked for.
		 */
		TArray<uint8> MusicBytes;

		/**
		 * The bytes of the Score.
		 */
		TArray<uint8> ScoreBytes;

		/**
		 * The Score, or why there is none. Written once, by the game thread or by the task,
		 * before `bIsThere` is set; read by the game thread alone, after it.
		 */
		TOptional<TValueOrError<TSharedRef<const FLoadedScore>, FString>> Outcome;

		/**
		 * How many of its files are still to come. The game thread's alone.
		 */
		int32 FilesToCome = 0;

		/**
		 * Whether the outcome is written.
		 */
		std::atomic<bool> bIsThere = false;

		/**
		 * Whether nobody waits for it any more.
		 */
		std::atomic<bool> bIsLetGo = false;

		/**
		 * Whether it has all its files and is made ready, or was. The game thread's alone.
		 */
		bool IsBeingMade() const
		{
			return FilesToCome == 0;
		}

		/**
		 * Writes the outcome, once: a second file that does not come changes nothing.
		 */
		void Come(TValueOrError<TSharedRef<const FLoadedScore>, FString>&& Result)
		{
			if (!bIsThere)
			{
				Outcome.Emplace(MoveTemp(Result));
				bIsThere = true;
			}
		}
	};

	/**
	 * What was made ready of the last Score, which one task at a time reads the next with.
	 */
	struct FScoreLoader::FShelf
	{
		/**
		 * Held by the task that reads.
		 */
		FCriticalSection Lock;

		/**
		 * What was made ready of the last Score.
		 */
		ScoreReader::FKept Kept;
	};

	namespace
	{
		/**
		 * A Score, shared: the last who holds it is the game thread, so a task gives its memory back.
		 */
		TSharedRef<const FLoadedScore> Shared(TUniquePtr<const FLoadedScore>&& Score)
		{
			return MakeShareable(Score.Release(), [](const FLoadedScore* const Old) {
				UE::Tasks::Launch(UE_SOURCE_LOCATION, [Old = TUniquePtr<const FLoadedScore>(Old)]() mutable {
					Old.Reset();
				}, UE::Tasks::ETaskPriority::BackgroundNormal);
			});
		}
	}

	FScoreLoader::FScoreLoader(const TOptional<int32> Port, FSoundWorker Worker) : Port(Port), Worker(MoveTemp(Worker)), Shelf(MakeShared<FShelf>())
	{
	}

	FScoreLoader::~FScoreLoader()
	{
		Drop();
	}

	TOptional<FString> FScoreLoader::AddressOfMusic(const int32 Port, const FStringView Id)
	{
		return FileFetch::AddressOf(Port, TEXTVIEW("/music/"), Id, TEXTVIEW(".json"));
	}

	TOptional<FString> FScoreLoader::AddressOfScore(const int32 Port, const FStringView Id)
	{
		return FileFetch::AddressOf(Port, TEXTVIEW("/scores/"), Id, TEXTVIEW(".json"));
	}

	void FScoreLoader::Load(const FScoreIds& Ids)
	{
		if (Newest && Newest->Ids == Ids)
		{
			return;
		}

		if (Newest && Newest->IsBeingMade())
		{
			if (Before)
			{
				Before->bIsLetGo = true;
			}

			Before = Newest;
		}
		else if (Newest)
		{
			Newest->bIsLetGo = true;
		}

		const TSharedRef<FWork> Work = MakeShared<FWork>();
		Work->Ids = Ids;
		Newest = Work;

		if (!Port)
		{
			Work->Come(MakeError(FString(FileFetch::NobodyServes)));
			return;
		}

		if (KnownMusic && Ids.Music == KnownMusicId)
		{
			Work->Music = KnownMusic;
			Work->FilesToCome = 1;
			MusicFetch = FileFetch::FFetch();
		}
		else
		{
			Work->FilesToCome = 2;
			MusicFetch = Fetch(AddressOfMusic(*Port, Ids.Music), MusicReader::MostBytes, &FWork::MusicBytes);
		}

		ScoreFetch = Fetch(AddressOfScore(*Port, Ids.Score), ScoreReader::MostBytes, &FWork::ScoreBytes);
	}

	FileFetch::FFetch FScoreLoader::Fetch(const TOptional<FString>& Address, const int32 MostBytes, TArray<uint8> FWork::* const Bytes)
	{
		return FileFetch::Fetch(Address, {.MostBytes = MostBytes, .TimeoutSeconds = TimeoutSeconds}, [Work = Newest.ToSharedRef(), Kept = Shelf, Making = Worker, Bytes](FileFetch::FOutcome&& File) {
			if (File.HasError())
			{
				Work->Come(MakeError(File.StealError()));
				return;
			}

			(*Work).*Bytes = File.StealValue();
			--Work->FilesToCome;
			MakeOnceThere(Work, Kept, Making);
		});
	}

	void FScoreLoader::MakeOnceThere(const TSharedRef<FWork>& Work, const TSharedRef<FShelf>& Shelf, const FSoundWorker& Worker)
	{
		if (!Work->IsBeingMade())
		{
			return;
		}

		Worker([Work, Shelf]() {
			const FScopeLock Lock(&Shelf->Lock);

			if (!Work->bIsLetGo)
			{
				Work->Come(Make(*Work, *Shelf));
			}
		});
	}

	TValueOrError<TSharedRef<const FLoadedScore>, FString> FScoreLoader::Make(FWork& Work, FShelf& Shelf)
	{
		if (!Work.Music)
		{
			TValueOrError<FMeasuredMusic, FRefusal> Music = MusicReader::Read(Work.MusicBytes);

			if (Music.HasError())
			{
				return MakeError(TEXT("The music is refused: ") + Music.GetError().Message);
			}

			Work.Music = MakeShared<const FMeasuredMusic>(Music.StealValue());
		}

		if (Work.Music->Track() != Work.Ids.Track)
		{
			return MakeError(FString::Printf(TEXT("The music is refused: Track is %s, another than the one that is asked for (same-track)."), *Work.Music->Track()));
		}

		TValueOrError<FScoreDocument, FRefusal> Score = ScoreReader::Read(Work.ScoreBytes, Work.Ids.Track, Shelf.Kept);

		if (Score.HasError())
		{
			return MakeError(TEXT("The Score is refused: ") + Score.GetError().Message);
		}

		return MakeValue(Shared(MakeUnique<const FLoadedScore>(Work.Music.ToSharedRef(), Score.StealValue())));
	}

	void FScoreLoader::Drop()
	{
		for (TSharedPtr<FWork>* const Work : {&Newest, &Before})
		{
			if (*Work)
			{
				(*Work)->bIsLetGo = true;
				Work->Reset();
			}
		}

		MusicFetch = FileFetch::FFetch();
		ScoreFetch = FileFetch::FFetch();
	}

	TOptional<FScoreLoader::FOutcome> FScoreLoader::Take()
	{
		TSharedPtr<FWork> Come;

		if (Newest && Newest->bIsThere)
		{
			Come = Newest;
			Drop();
		}
		else if (Before && Before->bIsThere)
		{
			Come = MoveTemp(Before);
		}

		if (!Come)
		{
			return {};
		}

		if (Come->Outcome->HasValue())
		{
			KnownMusic = Come->Music;
			KnownMusicId = Come->Ids.Music;
		}

		return FOutcome{.Ids = Come->Ids, .Score = MoveTemp(*Come->Outcome)};
	}
}

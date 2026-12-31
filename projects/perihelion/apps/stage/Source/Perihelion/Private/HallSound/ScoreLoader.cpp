#include "HallSound/ScoreLoader.h"

#include <atomic>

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
		 * The Score, or why there is none; none of the two where it was let go before its task began. Written
		 * once, by the game thread or by the task, before `bIsThere` is set; read by the game thread alone, after it.
		 */
		TOptional<TValueOrError<TSharedRef<const FLoadedScore>, FString>> Outcome;

		/**
		 * How many of its files are still to come. The game thread's alone.
		 */
		int32 FilesToCome = 0;

		/**
		 * Whether nothing more is done for it.
		 */
		std::atomic<bool> bIsThere = false;

		/**
		 * Whether nobody waits for it any more.
		 */
		std::atomic<bool> bIsLetGo = false;

		/**
		 * Writes why there is no Score, once: a second file that does not come changes nothing.
		 */
		void Fail(FString Why)
		{
			if (!bIsThere)
			{
				Outcome.Emplace(MakeError(MoveTemp(Why)));
				bIsThere = true;
			}
		}
	};

	/**
	 * What was made ready of the last Score. The one task that makes a Score reads and
	 * writes it, and the next starts only once the game thread has seen that one end.
	 */
	struct FScoreLoader::FShelf
	{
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

		MusicFetch = FileFetch::FFetch();
		ScoreFetch = FileFetch::FFetch();

		if (Making && !Making->bIsLetGo && Making->Ids == Ids)
		{
			Newest = Making;
			return;
		}

		const TSharedRef<FWork> Work = MakeShared<FWork>();
		Work->Ids = Ids;
		Newest = Work;

		if (!Port)
		{
			Work->Fail(FileFetch::NobodyServes);
			return;
		}

		if (KnownMusic && Ids.Music == KnownMusicId)
		{
			Work->Music = KnownMusic;
			Work->FilesToCome = 1;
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
		return FileFetch::Fetch(Address, {.MostBytes = MostBytes, .TimeoutSeconds = TimeoutSeconds}, [Work = Newest.ToSharedRef(), Bytes](FileFetch::FOutcome&& File) {
			if (File.HasError())
			{
				Work->Fail(File.StealError());
				return;
			}

			(*Work).*Bytes = File.StealValue();
			--Work->FilesToCome;
		});
	}

	void FScoreLoader::MakeNext()
	{
		if (Making || !Newest || Newest->bIsThere || Newest->FilesToCome > 0)
		{
			return;
		}

		Making = Newest;
		Worker([Work = Making.ToSharedRef(), Kept = Shelf]() {
			if (!Work->bIsLetGo)
			{
				Work->Outcome.Emplace(Make(*Work, *Kept));
			}

			Work->bIsThere = true;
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
		// The one that is being made is not forgotten: the next begins only once it has ended.
		if (Making)
		{
			Making->bIsLetGo = true;
		}

		Newest.Reset();
		MusicFetch = FileFetch::FFetch();
		ScoreFetch = FileFetch::FFetch();
	}

	TOptional<FScoreLoader::FOutcome> FScoreLoader::Take()
	{
		TSharedPtr<FWork> Come;

		if (Making && Making->bIsThere)
		{
			Come = MoveTemp(Making);
		}

		// One whose files do not come is there without having been made. One that is still being made
		// is not asked again: it may have ended since, and would be let go here before it has come.
		if (Newest && Newest != Making && Newest->bIsThere)
		{
			Come = Newest;
			Drop();
		}

		MakeNext();

		if (!Come || Come->bIsLetGo)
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

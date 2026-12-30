#include "Stage/OpeningNames.h"

#include "Logging/StructuredLog.h"

#include "Stage/StageLog.h"
#include "Svg/SvgDrawing.h"

namespace Perihelion
{
	FOpeningNames::FOpeningNames()
	{
		const std::atomic<bool> bIsGivenUp = false;
		StagesOwn = WallNames::NameOf(WallNames::StagesOwn, Typefaces, bIsGivenUp);
	}

	FOpeningNames::~FOpeningNames()
	{
		GiveUp();
		Wait();
	}

	TSharedPtr<const FWallName> FOpeningNames::Own() const
	{
		return StagesOwn;
	}

	void FOpeningNames::Draw(FString Artist)
	{
		GiveUp();
		Asked = MakeShared<FWork>();
		// Each waits for the one before it: FreeType reads a typeface for one thread at a time.
		Asked->Task = UE::Tasks::Launch(TEXT("OpeningNames"), [this, Work = Asked, Artist = MoveTemp(Artist)]() {
			const double Start = FPlatformTime::Seconds();
			const TSharedPtr<const FWallName> Name = WallNames::NameOf(Artist, Typefaces, Work->bIsGivenUp);
			Work->Name = Name ? Name : StagesOwn;

			if (Name)
			{
				UE_LOGFMT(LogPerihelionStage, Log, "Drew an artist's name of {Letters} letters in {Milliseconds} ms.", Name->Drawing->Names.Num(), FMath::RoundToInt32(1000.0 * (FPlatformTime::Seconds() - Start)));
			}
		}, UE::Tasks::Prerequisites(Last), UE::Tasks::ETaskPriority::BackgroundNormal);
		Last = Asked->Task;
	}

	void FOpeningNames::GiveUp()
	{
		if (Asked)
		{
			Asked->bIsGivenUp = true;
			Asked.Reset();
		}
	}

	bool FOpeningNames::IsAwaited() const
	{
		return Asked.IsValid();
	}

	TSharedPtr<const FWallName> FOpeningNames::Take()
	{
		if (!Asked || !Asked->Task.IsCompleted())
		{
			return nullptr;
		}

		const TSharedPtr<const FWallName> Name = Asked->Name;
		Asked.Reset();

		return Name;
	}

	void FOpeningNames::Wait() const
	{
		Last.Wait();
	}
}

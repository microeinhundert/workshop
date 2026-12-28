#include "Stage/OpeningNames.h"

namespace Perihelion
{
	FOpeningNames::FOpeningNames()
	{
		OwnWork->Task = UE::Tasks::Launch(TEXT("OpeningNames.Own"), [this, Work = OwnWork]() {
			Work->Name = WallNames::NameOf(WallNames::StagesOwn, Typefaces, Work->bIsGivenUp);
		}, UE::Tasks::ETaskPriority::BackgroundNormal);
		Last = OwnWork->Task;
	}

	FOpeningNames::~FOpeningNames()
	{
		OwnWork->bIsGivenUp = true;
		GiveUp();
		Wait();
	}

	TSharedPtr<const FWallName> FOpeningNames::Own() const
	{
		return OwnWork->Task.IsCompleted() ? OwnWork->Name : nullptr;
	}

	void FOpeningNames::Draw(FString Artist)
	{
		GiveUp();
		Asked = MakeShared<FWork>();
		// Each waits for the one before it: FreeType reads a typeface for one thread at a time.
		Asked->Task = UE::Tasks::Launch(TEXT("OpeningNames"), [this, Work = Asked, Artist = MoveTemp(Artist)]() {
			const TSharedPtr<const FWallName> Name = WallNames::NameOf(Artist, Typefaces, Work->bIsGivenUp);
			Work->Name = Name ? Name : OwnWork->Name;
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

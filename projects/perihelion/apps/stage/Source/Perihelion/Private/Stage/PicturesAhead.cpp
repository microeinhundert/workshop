#include "Stage/PicturesAhead.h"

#include "Async/ParallelFor.h"

#include "Stage/RoomLights.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	FPicturesAhead::FPicturesAhead(const FProgrammer& InProgrammer, const FShowState& InState, const int32 InFirst, const double InRate) : Programmer(InProgrammer), State(InState), First(InFirst), Rate(InRate)
	{
	}

	bool FPicturesAhead::Serves(const int32 Step) const
	{
		return Step >= First && Step - First <= FRoomLights::StepsAhead(Rate);
	}

	TOptional<FLinearColor> FPicturesAhead::At(const int32 Step, const int32 Last, const std::atomic<bool>& bIsOvertaken)
	{
		const int32 Place = Step - First - 1;

		if (!Drawn.IsValidIndex(Place) || !Drawn[Place])
		{
			if (!PictureAt)
			{
				PictureAt = Programmer.PicturesFrom(State);
			}

			// As many at a time as five seconds take at the show's own pace, and the rest of a faster show only where
			// no flash was left out before.
			const int32 End = FMath::Min(Place + FRoomLights::StepsAhead(1.0), Last - First);
			Drawn.SetNum(FMath::Max(Drawn.Num(), End));

			// Each follows from its beat alone, so the worker threads share them out, behind whatever a frame waits
			// for.
			ParallelFor(TEXT("PicturesAhead.At"), End - Place, 1, [this, Place, &bIsOvertaken](const int32 Offset) {
				TOptional<FLinearColor>& Light = Drawn[Place + Offset];

				if (!Light && !bIsOvertaken)
				{
					const double Seconds = ShowSteps::Wrapped(ShowSteps::MomentOf(First + 1 + Place + Offset));
					Light = PictureAt(Programmer.StateAt(Seconds, Rate).Clock.Beat);
				}
			}, EParallelForFlags::BackgroundPriority);
		}

		return Drawn[Place];
	}
}

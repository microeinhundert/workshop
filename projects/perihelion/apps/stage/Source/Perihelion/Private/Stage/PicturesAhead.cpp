#include "Stage/PicturesAhead.h"

#include "Async/ParallelFor.h"

#include "Score/Opening.h"
#include "Stage/RoomLights.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The most threads that draw ahead at once. A step can hold a thread for ten milliseconds, and a frame that
		 * draws its own light meanwhile must still find threads to share it with.
		 */
		constexpr int32 MostThreads = 4;
	}

	FPicturesAhead::FPicturesAhead(FProgrammer InProgrammer, FShowState InState, const int32 InFirst, const double InRate, const bool bInIsRinging)
		: Programmer(MoveTemp(InProgrammer)), State(MoveTemp(InState)), First(InFirst), Rate(InRate), bIsRinging(bInIsRinging)
	{
	}

	bool FPicturesAhead::Serves(const int32 Step, const bool bDoesHitRing) const
	{
		const bool bHasSameHit = bDoesHitRing == bIsRinging || ShowSteps::MomentOf(Step) >= Opening::RingSeconds;

		return bHasSameHit && Step >= First && Step - First <= FRoomLights::StepsAhead(Rate);
	}

	FPanelsLight FPicturesAhead::LightAt(const int32 Step) const
	{
		const double Seconds = ShowSteps::MomentOf(Step);

		if (bIsRinging && Seconds < Opening::RingSeconds)
		{
			const FShowState Ringing = Programmer.StateAt({.Seconds = Seconds, .OpeningSeconds = Opening::LengthSeconds + Seconds}, Rate);

			return Programmer.PicturesFrom(Ringing)(Ringing.Clock.Beat);
		}

		return PictureAt(Programmer.StateAt({.Seconds = ShowSteps::Wrapped(Seconds)}, Rate).Clock.Beat);
	}

	TOptional<FPanelsLight> FPicturesAhead::At(const int32 Step, const int32 Last, const std::atomic<bool>& bIsOvertaken)
	{
		const int32 Place = Step - First - 1;

		if (!Drawn.IsValidIndex(Place) || !Drawn[Place])
		{
			if (!PictureAt)
			{
				PictureAt = Programmer.PicturesFrom(State);
			}

			// As many at a time as five seconds take at the show's own pace, and
			// the rest of a faster show only where no flash was left out before.
			const int32 End = FMath::Min(Place + FRoomLights::StepsAhead(1.0), Last - First);
			Drawn.SetNum(FMath::Max(Drawn.Num(), End));

			// Each follows from its beat alone, so some of the worker
			// threads share them out, behind whatever a frame waits for.
			const int32 StepsAThread = FMath::DivideAndRoundUp(End - Place, MostThreads);
			ParallelFor(TEXT("PicturesAhead.At"), End - Place, StepsAThread, [this, Place, &bIsOvertaken](const int32 Offset) {
				TOptional<FPanelsLight>& Light = Drawn[Place + Offset];

				if (!Light && !bIsOvertaken)
				{
					Light = LightAt(First + 1 + Place + Offset);
				}
			}, EParallelForFlags::BackgroundPriority);
		}

		return Drawn[Place];
	}
}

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

	FPicturesAhead::FPicturesAhead(FProgrammer InProgrammer, FPlayback InPlayback, FShowMoment InFrom, const double InRate)
		: Programmer(MoveTemp(InProgrammer)), Playback(MoveTemp(InPlayback)), From(MoveTemp(InFrom)), First(ShowSteps::Nearest(From.Seconds)), Rate(InRate),
		  State(Programmer.StateOver(Playback.StateAt(From.OpeningSeconds ? Playback.MomentInShow(From, Opening::RingSeconds) : From), Rate))
	{
	}

	bool FPicturesAhead::Serves(const int32 Step, const bool bDoesHitRing) const
	{
		const bool bHasSameHit = bDoesHitRing == From.OpeningSeconds.IsSet() || ShowSteps::MomentOf(Step) >= Opening::RingSeconds;

		return bHasSameHit && Step >= First && Step - First <= FRoomLights::StepsAhead(Rate);
	}

	FPanelsLight FPicturesAhead::LightAt(const int32 Step) const
	{
		const FShowMoment Moment = Playback.MomentInShow(From, ShowSteps::MomentOf(Step));

		if (Moment.IsDark())
		{
			return {};
		}

		const FShowState Then = Programmer.StateOver(Playback.StateAt(Moment), Rate);

		return Moment.OpeningSeconds || Playback.HasClips() ? Programmer.PicturesFrom(Then)(Then.Clock.Beat) : PictureAt(Then.Clock.Beat);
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

#include "Stage/LookAhead.h"

#include "Stage/ShowSteps.h"

namespace Perihelion
{
	bool FLookAhead::WouldHoldBack(const std::atomic<bool>& bIsOvertaken) const
	{
		FShowFrame Now = Under;
		FMeasuredPicture Picture = Measured;
		Programmer.LayHeadsAndScreens(Now, Picture);

		const bool bDoHeadsRun = Rate > 0.0 && Programmer.DoesLightRun();
		FRoomLights::FRunOn RunOn;

		if (bDoHeadsRun || Pictures)
		{
			const int32 First = ShowSteps::Nearest(Seconds);

			RunOn = [this, bDoHeadsRun, First, Last = First + FRoomLights::StepsAhead(Rate), &bIsOvertaken](const double Ahead, FShowFrame& Frame) {
				if (bDoHeadsRun)
				{
					Programmer.RunLight(Under, Programmer.StateAt({.Seconds = ShowSteps::Wrapped(Seconds + Ahead)}, Rate).Clock.Beat, Frame);
				}

				if (Pictures)
				{
					Frame.Picture = Pictures->At(FMath::Min(First + ShowSteps::Nearest(Ahead), Last), Last, bIsOvertaken).Get(Frame.Picture);
				}
			};
		}

		return Lights.WouldHoldBack(MoveTemp(Now), Step, RunOn);
	}
}

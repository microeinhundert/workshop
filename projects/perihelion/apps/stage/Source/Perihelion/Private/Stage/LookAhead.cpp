#include "Stage/LookAhead.h"

#include "Score/Opening.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	bool FLookAhead::WouldHoldBack(const std::atomic<bool>& bIsOvertaken) const
	{
		FShowFrame Now = Under;
		FMeasuredPicture Picture = Measured;
		Programmer.LayHeadsAndScreens(Now, Picture);

		const bool bDoHeadsRun = Rate > 0.0 && Programmer.DoesLightRun();
		FShowFrame Beneath = Under;
		FRoomLights::FRunOn RunOn;

		if (bDoHeadsRun || Pictures)
		{
			const int32 First = ShowSteps::Nearest(Seconds);

			RunOn = [this, bDoHeadsRun, &Beneath, First, Last = First + FRoomLights::StepsAhead(Rate), &bIsOvertaken](const double Ahead, FShowFrame& Frame) {
				const double Then = Seconds + Ahead;

				if (bIsRinging && Then < Opening::RingSeconds)
				{
					Beneath = Programmer.FrameUnderHeads(Programmer.StateAt({.Seconds = Then, .OpeningSeconds = Opening::LengthSeconds + Then}, Rate), Step.DeviceSeconds + Ahead, 0.0);
					const FPanelsLight Picture = Frame.Picture;
					Frame = Beneath;
					Programmer.LayHeads(Frame);
					Frame.Picture = Picture;
				}
				else if (bDoHeadsRun)
				{
					Programmer.RunLight(Beneath, Programmer.StateAt({.Seconds = ShowSteps::Wrapped(Then)}, Rate).Clock.Beat, Frame);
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

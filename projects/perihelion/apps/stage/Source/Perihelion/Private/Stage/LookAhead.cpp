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
		FShowFrame Beneath = Under;
		FRoomLights::FRunOn RunOn;

		const bool bDoClipsPlay = Rate > 0.0 && Playback.HasClips();

		if (bDoHeadsRun || bDoClipsPlay || Pictures)
		{
			const int32 First = ShowSteps::Nearest(From.Seconds);

			RunOn = [this, bDoHeadsRun, bDoClipsPlay, &Beneath, First, Last = First + FRoomLights::StepsAhead(Rate), &bIsOvertaken](const double Ahead, FShowFrame& Frame) {
				if (bIsOvertaken)
				{
					return false;
				}

				const FShowMoment Then = Playback.MomentInShow(From, From.Seconds + Ahead);

				if (bDoClipsPlay || Then.OpeningSeconds || Then.IsDark())
				{
					Beneath = Programmer.FrameUnderHeads(Programmer.StateOver(Playback.StateAt(Then), Rate), Step.DeviceSeconds + Ahead, 0.0);
					const FPanelsLight Picture = Frame.Picture;
					Frame = Beneath;
					Programmer.LayHeads(Frame);
					Frame.Picture = Picture;
				}
				else if (bDoHeadsRun)
				{
					Programmer.RunLight(Beneath, Programmer.StateOver(Playback.StateAt(Then), Rate).Clock.Beat, Frame);
				}

				if (Pictures)
				{
					Frame.Picture = Pictures->At(FMath::Min(First + ShowSteps::Nearest(Ahead), Last), Last, bIsOvertaken).Get(Frame.Picture);
				}

				return true;
			};
		}

		return Lights.WouldHoldBack(MoveTemp(Now), Step, RunOn);
	}
}

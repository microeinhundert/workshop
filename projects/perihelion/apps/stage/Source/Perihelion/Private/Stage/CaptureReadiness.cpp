#include "Stage/CaptureReadiness.h"

#include "Misc/RunResult.h"

namespace Perihelion::CaptureReadiness
{
	FWait WaitWhile(const TFunctionRef<bool()> IsBusy, const double LimitSeconds, const TFunctionRef<double()> Now, const TFunctionRef<void(double)> Sleep)
	{
		const double Start = Now();
		FWait Wait;

		while (IsBusy())
		{
			Wait.Seconds = Now() - Start;

			if (Wait.Seconds >= LimitSeconds)
			{
				Wait.bIsReady = false;
				return Wait;
			}

			UE::RunResult::NoteGameThreadHeartBeat();
			Sleep(StepSeconds);
		}

		Wait.Seconds = Now() - Start;

		return Wait;
	}
}

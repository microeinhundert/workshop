#include "Stage/StandInShow.h"

#include "Stage/Desk.h"

namespace Perihelion::StandInShow
{
	FShowFrame FrameAt(const double Seconds, const bool bIsIsolated, const FProgrammer& Programmer)
	{
		FShowFrame Frame;
		Frame.Show.Seconds = Seconds;
		Frame.Show.Beat = Seconds * FDesk::BeatsPerMinute / 60.0;
		Frame.Show.bIsIsolated = bIsIsolated;

		return Frame;
	}
}

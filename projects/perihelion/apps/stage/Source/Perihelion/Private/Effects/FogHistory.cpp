#include "Effects/FogHistory.h"

#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"

namespace
{
	/**
	 * What the effects say of the fog's history.
	 */
	DEFINE_LOG_CATEGORY_STATIC(LogPerihelionFogHistory, Log, All);

	/**
	 * How much of the light may change from one frame to the next for the haze to count as steady: a hundredth, under
	 * what an eye tells.
	 */
	constexpr double SteadyShare = 0.01;

	/**
	 * How many frames the sample count is raised for at the start of a run. One draws with every pipeline; two more
	 * leave room for a first frame the renderer drops.
	 */
	constexpr uint64 WarmFrames = 3;
}

FFogHistory::~FFogHistory()
{
	Release();
}

void FFogHistory::Follow(const double Lumens)
{
	const bool bIsSteady = FMath::Abs(Lumens - Followed) <= SteadyShare * FMath::Max(Lumens, Followed);
	Followed = Lumens;
	FollowedFrame = GFrameCounter;

	if (bIsSteady)
	{
		Settle();
	}
	else if (Weight.Hold())
	{
		Samples.Hold();
	}
	else
	{
		Samples.Release();
		SayWhereKept();
	}
}

void FFogHistory::Warm()
{
	if (!WarmUntil)
	{
		WarmUntil = GFrameCounter + WarmFrames;
		Samples.Hold();
	}
}

void FFogHistory::Release()
{
	Weight.Release();
	Samples.Release();
}

void FFogHistory::ReleaseWhereIdle()
{
	if (GFrameCounter > FollowedFrame + 1)
	{
		Settle();
	}
}

void FFogHistory::Settle()
{
	Weight.Release();

	if (GFrameCounter >= WarmUntil.Get(0))
	{
		Samples.Release();
	}
}

void FFogHistory::SayWhereKept()
{
	const IConsoleVariable* const Variable = Weight.Variable();

	if (!Variable || Weight.IsChosenForRun() || bHasSaidSet)
	{
		return;
	}

	UE_LOGFMT(LogPerihelionFogHistory, Error, "A flame's glow stays in the haze after the flame: {Variable} is set by {Setter}, above the effects, which drop it while their light changes. Take the line out of the settings.", Weight.GetName(),
		GetConsoleVariableSetByName(Variable->GetFlags()));
	bHasSaidSet = true;
}

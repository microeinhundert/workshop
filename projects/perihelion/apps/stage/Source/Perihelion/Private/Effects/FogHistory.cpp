#include "Effects/FogHistory.h"

#include "HAL/IConsoleManager.h"

namespace
{
	/**
	 * How much of the light may change from one frame to the next for the haze to count as steady: a hundredth, under what an eye tells.
	 */
	constexpr double SteadyShare = 0.01;

	/**
	 * The priority the weight is written at: the last below a run's own settings, which the command line gives as lines of the engine's `[ConsoleVariables]`.
	 */
	constexpr EConsoleVariableFlags Priority = ECVF_SetByGameOverride;

	/**
	 * The fog's weight, null where the renderer has none.
	 */
	IConsoleVariable* Weight()
	{
		return IConsoleManager::Get().FindConsoleVariable(TEXT("r.VolumetricFog.HistoryWeight"));
	}

	/**
	 * Whether a person or a tool has set the weight for this run.
	 */
	bool IsSetForRun(const IConsoleVariable& Variable)
	{
		return static_cast<uint32>(Variable.GetFlags() & ECVF_SetByMask) > static_cast<uint32>(Priority);
	}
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
		Release();
		return;
	}

	if (IConsoleVariable* const Variable = Weight(); Variable && !Found && !IsSetForRun(*Variable))
	{
		Found = Variable->GetFloat();
		Variable->Set(0.0f, Priority);
	}
}

void FFogHistory::Release()
{
	if (!Found)
	{
		return;
	}

	// A setting made for the run since the history was dropped stands.
	if (IConsoleVariable* const Variable = Weight(); Variable && !IsSetForRun(*Variable))
	{
		Variable->Set(*Found, Priority);
	}

	Found.Reset();
}

void FFogHistory::ReleaseWhereIdle()
{
	if (GFrameCounter > FollowedFrame + 1)
	{
		Release();
	}
}

#include "Effects/FogHistory.h"

#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "Misc/CommandLine.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionFogHistory, Log, All);

namespace
{
	/**
	 * How much of the light may change from one frame to the next for the haze to count as steady: a hundredth, under what an eye tells.
	 */
	constexpr double SteadyShare = 0.01;

	/**
	 * The priority the weight is written at: the last below a run's own settings. A capture's `--set` is a line of the engine settings' `[ConsoleVariables]`, which the engine applies at
	 * `ECVF_SetBySystemSettingsIni` (`UE::ConfigUtilities::ApplyCVarSettingsFromIni`).
	 */
	constexpr EConsoleVariableFlags Priority = ECVF_SetByProjectSetting;

	constexpr const TCHAR* WeightName = TEXT("r.VolumetricFog.HistoryWeight");

	/**
	 * The fog's weight, null where the renderer has none.
	 */
	IConsoleVariable* Weight()
	{
		return IConsoleManager::Get().FindConsoleVariable(WeightName);
	}

	/**
	 * The priority a variable was last set at.
	 */
	uint32 PriorityOf(const IConsoleVariable& Variable)
	{
		return static_cast<uint32>(Variable.GetFlags() & ECVF_SetByMask);
	}

	/**
	 * Whether the weight is set above the effects' own priority, where they leave it as it is.
	 */
	bool IsSetAbove(const IConsoleVariable& Variable)
	{
		return PriorityOf(Variable) > static_cast<uint32>(Priority);
	}

	/**
	 * Whether whoever runs this game chose the weight: at the console, as a bench's variant does, or on the command line, as a capture's `--set` does.
	 */
	bool IsChosenForRun(const IConsoleVariable& Variable)
	{
		return PriorityOf(Variable) == static_cast<uint32>(ECVF_SetByConsole) || FCString::Stristr(FCommandLine::Get(), WeightName) != nullptr;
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

	IConsoleVariable* const Variable = Weight();

	if (!Variable || Found)
	{
		return;
	}

	if (!IsSetAbove(*Variable))
	{
		Found = Variable->GetFloat();
		Variable->Set(0.0f, Priority);
	}
	else if (!IsChosenForRun(*Variable) && !bHasSaidSet)
	{
		UE_LOGFMT(LogPerihelionFogHistory, Error, "A flame's glow stays in the haze after the flame: {Variable} is set by {Setter}, above the effects, which drop it while their light changes. Take the line out of the settings.", WeightName,
			GetConsoleVariableSetByName(Variable->GetFlags()));
		bHasSaidSet = true;
	}
}

void FFogHistory::Release()
{
	if (!Found)
	{
		return;
	}

	// A setting made for the run since the history was dropped stands.
	if (IConsoleVariable* const Variable = Weight(); Variable && !IsSetAbove(*Variable))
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

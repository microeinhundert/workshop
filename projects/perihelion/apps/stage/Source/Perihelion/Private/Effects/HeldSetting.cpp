#include "Effects/HeldSetting.h"

#include "HAL/IConsoleManager.h"
#include "Misc/CommandLine.h"

namespace
{
	/**
	 * The priority a held value is written at: the last below a run's own settings. A capture's `--set` is a line of
	 * the engine settings' `[ConsoleVariables]`, which the engine applies at `ECVF_SetBySystemSettingsIni`
	 * (`UE::ConfigUtilities::ApplyCVarSettingsFromIni`).
	 */
	constexpr EConsoleVariableFlags Priority = ECVF_SetByProjectSetting;

	/**
	 * The priority a variable was last set at.
	 */
	uint32 PriorityOf(const IConsoleVariable& Variable)
	{
		return static_cast<uint32>(Variable.GetFlags() & ECVF_SetByMask);
	}

	/**
	 * Whether a variable is set above the effects' own priority, where they leave it as it is.
	 */
	bool IsSetAbove(const IConsoleVariable& Variable)
	{
		return PriorityOf(Variable) > static_cast<uint32>(Priority);
	}
}

FHeldSetting::FHeldSetting(const TCHAR* const InName, const float InValue) : Name(InName), Value(InValue)
{
}

bool FHeldSetting::Hold()
{
	IConsoleVariable* const Held = Variable();

	if (!Held || IsSetAbove(*Held))
	{
		return false;
	}

	if (!Found)
	{
		Found = Held->GetFloat();
		Held->Set(Value, Priority);
	}

	return true;
}

void FHeldSetting::Release()
{
	if (!Found)
	{
		return;
	}

	if (IConsoleVariable* const Held = Variable(); Held && !IsSetAbove(*Held))
	{
		Held->Set(*Found, Priority);
	}

	Found.Reset();
}

IConsoleVariable* FHeldSetting::Variable() const
{
	return IConsoleManager::Get().FindConsoleVariable(Name);
}

bool FHeldSetting::IsChosenForRun() const
{
	const IConsoleVariable* const Held = Variable();
	const bool bIsConsole = Held != nullptr && PriorityOf(*Held) == static_cast<uint32>(ECVF_SetByConsole);

	return bIsConsole || FCString::Stristr(FCommandLine::Get(), Name) != nullptr;
}

const TCHAR* FHeldSetting::GetName() const
{
	return Name;
}

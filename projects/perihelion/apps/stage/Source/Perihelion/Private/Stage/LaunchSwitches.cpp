#include "Stage/LaunchSwitches.h"

#include "Misc/Parse.h"

namespace Perihelion
{
	namespace
	{
		/** The switch that fixes the moment. */
		constexpr const TCHAR* TimeSwitch = TEXT("PerihelionTime=");

		/** The switch that fixes the view. */
		constexpr const TCHAR* ViewSwitch = TEXT("PerihelionView=");

		/** The switch that holds the transport. */
		constexpr const TCHAR* PausedSwitch = TEXT("PerihelionPaused");
	}

	FLaunchSwitches FLaunchSwitches::Parse(const TCHAR* const CommandLine)
	{
		FLaunchSwitches Switches;
		FString Time;
		FString View;

		if (FParse::Value(CommandLine, TimeSwitch, Time))
		{
			if (Time.IsNumeric())
			{
				Switches.Seconds = FCString::Atod(*Time);
			}
			else
			{
				Switches.Unreadable.Add(FString::Printf(TEXT("-%s%s"), TimeSwitch, *Time));
			}
		}

		if (FParse::Value(CommandLine, ViewSwitch, View))
		{
			Switches.View = Views::FromName(View);

			if (!Switches.View.IsSet())
			{
				Switches.Unreadable.Add(FString::Printf(TEXT("-%s%s"), ViewSwitch, *View));
			}
		}

		Switches.bIsPaused = FParse::Param(CommandLine, PausedSwitch);

		return Switches;
	}
}

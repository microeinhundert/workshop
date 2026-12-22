#pragma once

#include "CoreMinimal.h"

#include "Views.h"

namespace Perihelion
{
	/**
	 * What a run's command line fixes before the first frame, so a capture shows the same moment from the same place
	 * every time: `-PerihelionTime=<seconds>`, `-PerihelionView=<view>` (the view's name, `InCrowd`, or in kebab case,
	 * `in-crowd`) and `-PerihelionPaused`. The workspace's capture command passes them.
	 */
	struct FLaunchSwitches
	{
		/**
		 * The moment the transport starts at, seconds; none keeps the stage's opening moment.
		 */
		TOptional<double> Seconds;

		/**
		 * The view the stage starts in; none keeps the Floor view.
		 */
		TOptional<EPerihelionView> View;

		/**
		 * Whether the transport starts held, frozen as a capture holds its moment (`FDesk::Freeze`).
		 */
		bool bIsPaused = false;

		/**
		 * The switches whose values could not be read, as they were written, so the stage can log them.
		 */
		TArray<FString> Unreadable;

		/**
		 * The switches of a command line, `FCommandLine::Get()` in a run; a value that names no moment or no view is
		 * reported in `Unreadable` and otherwise ignored.
		 */
		static FLaunchSwitches Parse(const TCHAR* CommandLine);
	};
}

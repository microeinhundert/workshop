#pragma once

#include "CoreMinimal.h"

#include "PerihelionTrackLoad.h"
#include "Views.h"

namespace Perihelion
{
	/**
	 * A control of the flash warning.
	 */
	enum class EFlashWarningControl : uint8
	{
		/**
		 * The button that starts the show.
		 */
		Start,

		/**
		 * The switch that softens the flashes.
		 */
		Choice
	};

	/**
	 * What a run's command line fixes before the first frame, so a capture shows the same moment
	 * from the same place every time: `-PerihelionTime=<seconds>`, `-PerihelionOpening=<seconds>`
	 * with `-PerihelionArtist="<name>"`, `-PerihelionView=<view>` (the view's name, `InCrowd`, or in
	 * kebab case, `in-crowd`), `-PerihelionTrack=<id>`, `-PerihelionMusic=<id>` and `-PerihelionScore=<id>`,
	 * `-PerihelionPaused`, `-PerihelionSoftFlashes`, `-PerihelionWarned` and
	 * `-PerihelionWarning=start|choice`. The workspace's capture and game commands pass them.
	 */
	struct FLaunchSwitches
	{
		/**
		 * The moment the transport starts at, seconds; none keeps the moment the stage launches at.
		 */
		TOptional<double> Seconds;

		/**
		 * The moment of the opening the show starts from, seconds from
		 * the opening's start; none starts it in the show itself.
		 */
		TOptional<double> OpeningSeconds;

		/**
		 * Whose name that opening shows, empty for the stage's own.
		 */
		FString Artist;

		/**
		 * The view the stage starts in; none keeps the Floor view.
		 */
		TOptional<EPerihelionView> View;

		/**
		 * The track with its music and the score that the stage has loaded before its first
		 * frame, all three or none of them; none leaves the built-in show.
		 */
		TOptional<FPerihelionTrackLoad> Track;

		/**
		 * Whether the transport starts held, frozen as a capture holds its moment (`FDesk::Freeze`).
		 */
		bool bIsPaused = false;

		/**
		 * Whether the run softens its flashes from the start, whatever its viewer has kept.
		 */
		bool bAreFlashesSoftened = false;

		/**
		 * Whether whoever starts the run has warned its viewer of the show's flashes, so the stage does not.
		 */
		bool bIsWarned = false;

		/**
		 * The control the flash warning opens on, in a run that shows it
		 * whether or not it meets a viewer; none leaves that to `Warns`.
		 */
		TOptional<EFlashWarningControl> Warning;

		/**
		 * Whether the run writes a frame and ends (the engine's `-AgentCapture=`), so nobody watches it.
		 */
		bool bIsCapture = false;

		/**
		 * The switches whose values could not be read, as they were written, so the stage can log them.
		 */
		TArray<FString> Unreadable;

		/**
		 * The switches of a command line, `FCommandLine::Get()` in a run; a value that
		 * names nothing the switch takes is reported in `Unreadable` and otherwise ignored.
		 */
		static FLaunchSwitches Parse(const TCHAR* CommandLine);

		/**
		 * Whether the stage warns of the show's flashes before it plays, in a run that a person may watch or not.
		 */
		bool Warns(bool bIsWatched) const;

		/**
		 * Whether the run takes up what its viewer kept and keeps what that viewer
		 * changes: nobody's choice changes the pictures of a run that nobody watches.
		 */
		bool KeepsSettings(bool bIsWatched) const;
	};
}

#include "Stage/LaunchSwitches.h"

#include "Misc/Parse.h"

#include "Screens/WallNames.h"
#include "Stage/CommandRanges.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The switch that fixes the moment.
		 */
		constexpr const TCHAR* TimeSwitch = TEXT("PerihelionTime=");

		/**
		 * The switch that starts the show in its opening.
		 */
		constexpr const TCHAR* OpeningSwitch = TEXT("PerihelionOpening=");

		/**
		 * The switch that gives the opening its artist.
		 */
		constexpr const TCHAR* ArtistSwitch = TEXT("PerihelionArtist=");

		/**
		 * The switch that fixes the view.
		 */
		constexpr const TCHAR* ViewSwitch = TEXT("PerihelionView=");

		/**
		 * The switches that name the files of a show: its track, the music of that and the score.
		 */
		constexpr const TCHAR* ShowSwitches[] = {TEXT("PerihelionTrack="), TEXT("PerihelionMusic="), TEXT("PerihelionScore=")};

		/**
		 * The switch that holds the transport.
		 */
		constexpr const TCHAR* PausedSwitch = TEXT("PerihelionPaused");

		/**
		 * The switch that softens the flashes.
		 */
		constexpr const TCHAR* SoftFlashesSwitch = TEXT("PerihelionSoftFlashes");

		/**
		 * The switch that says the viewer has been warned.
		 */
		constexpr const TCHAR* WarnedSwitch = TEXT("PerihelionWarned");

		/**
		 * The switch that shows the flash warning, opened on a control.
		 */
		constexpr const TCHAR* WarningSwitch = TEXT("PerihelionWarning=");

		/**
		 * The engine's own switch that names a frame to write (`AgentCapture.cpp`).
		 */
		constexpr const TCHAR* CaptureSwitch = TEXT("AgentCapture=");

		/**
		 * The files of a show that a command line names, all of them or none; one
		 * that is no ID, or comes without the others, is reported as unreadable.
		 */
		TOptional<FPerihelionTrackLoad> TrackOf(const TCHAR* const CommandLine, TArray<FString>& Unreadable)
		{
			TArray<FString> Ids;
			TArray<FString> Given;

			for (const TCHAR* const Switch : ShowSwitches)
			{
				if (FString Id; FParse::Value(CommandLine, Switch, Id))
				{
					Given.Add(FString::Printf(TEXT("-%s%s"), Switch, *Id));

					if (CommandRanges::FDigest::IsOne(Id))
					{
						Ids.Add(MoveTemp(Id));
					}
				}
			}

			if (Ids.Num() == UE_ARRAY_COUNT(ShowSwitches))
			{
				return FPerihelionTrackLoad{.Track = Ids[0], .Music = Ids[1], .Score = Ids[2]};
			}

			Unreadable.Append(Given);

			return {};
		}
	}

	FLaunchSwitches FLaunchSwitches::Parse(const TCHAR* const CommandLine)
	{
		FLaunchSwitches Switches;
		FString Time;
		FString View;
		FString Warning;
		FString Capture;

		if (FParse::Value(CommandLine, TimeSwitch, Time))
		{
			// A number too long for a double reads as infinite, and the desk takes finite moments only.
			if (Time.IsNumeric() && FMath::IsFinite(FCString::Atod(*Time)))
			{
				Switches.Seconds = FCString::Atod(*Time);
			}
			else
			{
				Switches.Unreadable.Add(FString::Printf(TEXT("-%s%s"), TimeSwitch, *Time));
			}
		}

		if (FString Opening; FParse::Value(CommandLine, OpeningSwitch, Opening))
		{
			if (const double Moment = FCString::Atod(*Opening); Opening.IsNumeric() && FMath::IsFinite(Moment) && Moment >= 0.0)
			{
				Switches.OpeningSeconds = Moment;
			}
			else
			{
				Switches.Unreadable.Add(FString::Printf(TEXT("-%s%s"), OpeningSwitch, *Opening));
			}
		}

		// A name may hold a comma, which ends a value unless it is told not to.
		if (FString Artist; FParse::Value(CommandLine, ArtistSwitch, Artist, false))
		{
			if (!WallNames::WhyNoName(Artist))
			{
				Switches.Artist = Artist;
			}
			else
			{
				Switches.Unreadable.Add(FString::Printf(TEXT("-%s%s"), ArtistSwitch, *Artist));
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

		if (FParse::Value(CommandLine, WarningSwitch, Warning))
		{
			if (Warning == TEXT("start") || Warning == TEXT("choice"))
			{
				Switches.Warning = Warning == TEXT("start") ? EFlashWarningControl::Start : EFlashWarningControl::Choice;
			}
			else
			{
				Switches.Unreadable.Add(FString::Printf(TEXT("-%s%s"), WarningSwitch, *Warning));
			}
		}

		Switches.Track = TrackOf(CommandLine, Switches.Unreadable);
		Switches.bIsPaused = FParse::Param(CommandLine, PausedSwitch);
		Switches.bAreFlashesSoftened = FParse::Param(CommandLine, SoftFlashesSwitch);
		Switches.bIsWarned = FParse::Param(CommandLine, WarnedSwitch);
		Switches.bIsCapture = FParse::Value(CommandLine, CaptureSwitch, Capture);

		return Switches;
	}

	bool FLaunchSwitches::Warns(const bool bIsWatched) const
	{
		return Warning.IsSet() || (bIsWatched && !bIsCapture && !bIsWarned);
	}

	bool FLaunchSwitches::KeepsSettings(const bool bIsWatched) const
	{
		return bIsWatched && !bIsCapture;
	}
}

#include "Misc/AutomationTest.h"

#include "Stage/LaunchSwitches.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a run's command line fixes of the show before its first frame.
 */
BEGIN_DEFINE_SPEC(FLaunchSwitchesSpec, "Perihelion.LaunchSwitches", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FLaunchSwitchesSpec)

void FLaunchSwitchesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("reads the moment, the view and the pause a capture passes"), [this]() {
		const FLaunchSwitches Switches = FLaunchSwitches::Parse(TEXT("Perihelion.uproject -game -PerihelionView=in-crowd -PerihelionTime=45.46 -PerihelionPaused -AgentMode"));

		TestEqual(TEXT("Seconds"), Switches.Seconds.Get(-1.0), 45.46);
		TestTrue(TEXT("View"), Switches.View == EPerihelionView::InCrowd);
		TestTrue(TEXT("Paused"), Switches.bIsPaused);
		TestEqual(TEXT("Unreadable"), Switches.Unreadable.Num(), 0);
	});

	It(TEXT("reads the view by its enumerator's name too"), [this]() {
		const FLaunchSwitches Switches = FLaunchSwitches::Parse(TEXT("-PerihelionView=FrontRow"));

		TestTrue(TEXT("View"), Switches.View == EPerihelionView::FrontRow);
	});

	It(TEXT("leaves the opening transport and view to a command line without the switches"), [this]() {
		const FLaunchSwitches Switches = FLaunchSwitches::Parse(TEXT("Perihelion.uproject -game"));

		TestFalse(TEXT("Seconds"), Switches.Seconds.IsSet());
		TestFalse(TEXT("View"), Switches.View.IsSet());
		TestFalse(TEXT("Paused"), Switches.bIsPaused);
	});

	It(TEXT("reads the moment of the opening and whose name it shows, commas and spaces in it included"), [this]() {
		const FLaunchSwitches Switches = FLaunchSwitches::Parse(TEXT("Perihelion.uproject -game -PerihelionOpening=0 -PerihelionArtist=\"Crosby, Stills & Nash (Live)\" -PerihelionPaused"));

		TestEqual(TEXT("Opening"), Switches.OpeningSeconds.Get(-1.0), 0.0);
		TestEqual(TEXT("Artist"), Switches.Artist, FString(TEXT("Crosby, Stills & Nash (Live)")));
		TestFalse(TEXT("Seconds"), Switches.Seconds.IsSet());
		TestTrue(TEXT("Paused"), Switches.bIsPaused);

		const FLaunchSwitches Generic = FLaunchSwitches::Parse(TEXT("-PerihelionOpening=18.5"));
		TestEqual(TEXT("Opening of no artist"), Generic.OpeningSeconds.Get(-1.0), 18.5);
		TestTrue(TEXT("No artist"), Generic.Artist.IsEmpty());

		// What a request may not start the show with is no artist's name here either.
		for (const FString& Artist : {FString(TEXT("\u200d\u3164")), FString::ChrN(121, TEXT('a'))})
		{
			const FString Switch = FString::Printf(TEXT("-PerihelionArtist=%s"), *Artist);
			const FLaunchSwitches Refused = FLaunchSwitches::Parse(*Switch);
			TestTrue(FString::Printf(TEXT("No artist of %s"), *Switch), Refused.Artist.IsEmpty());
			TestEqual(FString::Printf(TEXT("Unreadable of %s"), *Switch), Refused.Unreadable, TArray<FString>{Switch});
		}

		for (const TCHAR* const Unreadable : {TEXT("-PerihelionOpening=soon"), TEXT("-PerihelionOpening=-3")})
		{
			TestFalse(FString::Printf(TEXT("Opening of %s"), Unreadable), FLaunchSwitches::Parse(Unreadable).OpeningSeconds.IsSet());
			TestEqual(FString::Printf(TEXT("Unreadable of %s"), Unreadable), FLaunchSwitches::Parse(Unreadable).Unreadable, TArray<FString>{Unreadable});
		}
	});

	It(TEXT("reads the files of a show, all three or none"), [this]() {
		const FString Track = FString::ChrN(64, TEXT('1'));
		const FString Music = FString::ChrN(64, TEXT('2'));
		const FString Score = FString::ChrN(64, TEXT('3'));
		const TArray<FString> Given = {TEXT("-PerihelionTrack=") + Track, TEXT("-PerihelionMusic=") + Music, TEXT("-PerihelionScore=") + Score};
		const FLaunchSwitches Switches = FLaunchSwitches::Parse(*FString::Join(Given, TEXT(" ")));

		TestTrue(TEXT("The three"), Switches.Track && Switches.Track->Track == Track && Switches.Track->Music == Music && Switches.Track->Score == Score);
		TestEqual(TEXT("Unreadable"), Switches.Unreadable.Num(), 0);
		TestFalse(TEXT("None without the switches"), FLaunchSwitches::Parse(TEXT("-game")).Track.IsSet());

		const FLaunchSwitches Alone = FLaunchSwitches::Parse(*Given[2]);
		TestFalse(TEXT("A Score alone is none"), Alone.Track.IsSet());
		TestEqual(TEXT("It is reported"), Alone.Unreadable, TArray<FString>{Given[2]});

		const TArray<FString> Path = {Given[0], Given[1], TEXT("-PerihelionScore=../show.json")};
		const FLaunchSwitches Named = FLaunchSwitches::Parse(*FString::Join(Path, TEXT(" ")));
		TestFalse(TEXT("A path is no ID"), Named.Track.IsSet());
		TestEqual(TEXT("They are reported"), Named.Unreadable, Path);
	});

	It(TEXT("reads softened flashes and the control the flash warning opens on"), [this]() {
		const FLaunchSwitches Switches = FLaunchSwitches::Parse(TEXT("-PerihelionSoftFlashes -PerihelionWarning=choice"));

		TestTrue(TEXT("Softened"), Switches.bAreFlashesSoftened);
		TestTrue(TEXT("Warning"), Switches.Warning == EFlashWarningControl::Choice);
		TestTrue(TEXT("Warning on its button"), FLaunchSwitches::Parse(TEXT("-PerihelionWarning=start")).Warning == EFlashWarningControl::Start);
		TestFalse(TEXT("Softened without the switch"), FLaunchSwitches::Parse(TEXT("-PerihelionWarning=choice")).bAreFlashesSoftened);
	});

	It(TEXT("reports a moment, a view or a control it cannot read instead of guessing"), [this]() {
		const FLaunchSwitches Switches = FLaunchSwitches::Parse(TEXT("-PerihelionTime=soon -PerihelionView=balcony -PerihelionWarning=loud"));

		TestFalse(TEXT("Seconds"), Switches.Seconds.IsSet());
		TestFalse(TEXT("View"), Switches.View.IsSet());
		TestFalse(TEXT("Warning"), Switches.Warning.IsSet());
		TestEqual(TEXT("Unreadable"), Switches.Unreadable, TArray<FString>{TEXT("-PerihelionTime=soon"), TEXT("-PerihelionView=balcony"), TEXT("-PerihelionWarning=loud")});
	});

	Describe(TEXT("the flash warning"), [this]() {
		It(TEXT("stands in a run that a person may watch, unless the person has been warned, and in no other"), [this]() {
			TestTrue(TEXT("Watched"), FLaunchSwitches::Parse(TEXT("Perihelion.uproject -game -RCWebControlEnable")).Warns(true));
			TestFalse(TEXT("Watched by a person who was warned"), FLaunchSwitches::Parse(TEXT("-game -PerihelionWarned")).Warns(true));
			TestFalse(TEXT("Not watched"), FLaunchSwitches::Parse(TEXT("-game -PerihelionTime=40")).Warns(false));
			TestFalse(TEXT("A capture that is not in agent mode"), FLaunchSwitches::Parse(TEXT("-game -AgentCapture=stage -AgentCaptureExit")).Warns(true));
		});

		It(TEXT("stands in a run that asks for it, watched or not"), [this]() {
			TestTrue(TEXT("Not watched"), FLaunchSwitches::Parse(TEXT("-game -PerihelionWarning=start")).Warns(false));
			TestTrue(TEXT("A capture"), FLaunchSwitches::Parse(TEXT("-game -PerihelionWarning=choice -AgentCapture=warning")).Warns(true));
		});
	});

	It(TEXT("keeps a viewer's settings only in a run that a person may watch"), [this]() {
		TestTrue(TEXT("Watched"), FLaunchSwitches::Parse(TEXT("-game")).KeepsSettings(true));
		TestTrue(TEXT("Watched by a person who was warned"), FLaunchSwitches::Parse(TEXT("-game -PerihelionWarned")).KeepsSettings(true));
		TestFalse(TEXT("Not watched"), FLaunchSwitches::Parse(TEXT("-game")).KeepsSettings(false));
		TestFalse(TEXT("A capture that is not in agent mode"), FLaunchSwitches::Parse(TEXT("-game -AgentCapture=stage")).KeepsSettings(true));
	});
}

#endif

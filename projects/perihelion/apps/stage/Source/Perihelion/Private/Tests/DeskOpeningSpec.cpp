#include "Misc/AutomationTest.h"

#include "PanelsLight.h"
#include "RigLights.h"
#include "Score.h"
#include "Score/Opening.h"
#include "Screens/ScreenPictures.h"
#include "Screens/WallNames.h"
#include "Stage/Desk.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The opening at the desk: how a show starts with it, what ends it, what never plays it, and that every way to one of
 * its moments shows the same. What it looks like is `OpeningSpec`'s.
 */
BEGIN_DEFINE_SPEC(FDeskOpeningSpec, "Perihelion.DeskOpening", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A millisecond: how close a moment must be.
 */
static constexpr double Millisecond = 0.001;

/**
 * The frames these specs play the desk in, seconds: a 60p picture's.
 */
static constexpr double FrameSeconds = 1.0 / 60.0;

/**
 * Plays a desk on by some seconds, frame by frame.
 */
static void Play(Perihelion::FDesk& Desk, const double Seconds)
{
	const int32 Frames = FMath::FloorToInt32(Seconds / FrameSeconds);

	for (int32 Frame = 0; Frame < Frames; ++Frame)
	{
		Desk.Advance(FrameSeconds);
	}

	Desk.Advance(Seconds - Frames * FrameSeconds);
}

/**
 * Has a desk hold or play on from where it stands.
 */
static void SetPlaying(Perihelion::FDesk& Desk, const bool bIsPlaying)
{
	Desk.SetTransport({.bIsPlaying = bIsPlaying});
}

/**
 * Whether the viewer has been warned of the flashes.
 */
static FPerihelionFlashes Warned(const bool bIsWarningGiven)
{
	FPerihelionFlashes Flashes;
	Flashes.bIsWarningGiven = bIsWarningGiven;

	return Flashes;
}

/**
 * Flashes that are softened or not, of a viewer who has been warned.
 */
static FPerihelionFlashes Softened(const bool bAreSoftened)
{
	FPerihelionFlashes Flashes;
	Flashes.bAreSoftened = bAreSoftened;

	return Flashes;
}

/**
 * The light a group of LED panels gives in a frame, by its place (`ScreenPictures::BrightnessOf`).
 */
static double LightOf(const Perihelion::FShowFrame& Frame, const int32 Group)
{
	return Perihelion::ScreenPictures::BrightnessOf(Frame.Picture.Groups[Group], Frame.Show.Screens.WallLevel);
}

/**
 * Checks that moments of the opening and of the beats it rings on show the same played to and jumped to.
 */
void TestReached(bool bIsSoftened);

/**
 * Checks that a desk plays the opening with so many seconds left, the show standing at its start.
 */
void TestOpening(const TCHAR* What, const Perihelion::FDesk& Desk, double SecondsLeft);

/**
 * Checks that a desk plays the show at a moment, seconds.
 */
void TestShow(const TCHAR* What, const Perihelion::FDesk& Desk, double Seconds);

/**
 * The cases of what the opening does with the rest of the desk: the programmer and the limit on flicker.
 */
void DefineAtTheDesk();
END_DEFINE_SPEC(FDeskOpeningSpec)

void FDeskOpeningSpec::TestOpening(const TCHAR* const What, const Perihelion::FDesk& Desk, const double SecondsLeft)
{
	const FPerihelionStageState State = Desk.State();
	TestTrue(FString::Printf(TEXT("%s: the opening plays"), What), State.Phase == EPerihelionPhase::Opening);
	TestEqual(FString::Printf(TEXT("%s: seconds left"), What), State.OpeningSecondsLeft, SecondsLeft, Millisecond);
	TestEqual(FString::Printf(TEXT("%s: the show's moment"), What), State.Seconds, 0.0);
	TestEqual(FString::Printf(TEXT("%s: the show's beat"), What), State.Beat, 0.0);
	TestEqual(FString::Printf(TEXT("%s: the show's act"), What), State.Act, 0);
}

void FDeskOpeningSpec::TestShow(const TCHAR* const What, const Perihelion::FDesk& Desk, const double Seconds)
{
	const FPerihelionStageState State = Desk.State();
	TestTrue(FString::Printf(TEXT("%s: the show plays"), What), State.Phase == EPerihelionPhase::Show);
	TestEqual(FString::Printf(TEXT("%s: seconds left"), What), State.OpeningSecondsLeft, 0.0);
	TestEqual(FString::Printf(TEXT("%s: the show's moment"), What), State.Seconds, Seconds, Millisecond);
}

void FDeskOpeningSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("a show started from its beginning"), [this]() {
		It(TEXT("plays the opening's 26.25 s first, and then the show from its first beat"), [this]() {
			FDesk Desk;
			TestShow(TEXT("A desk nothing was asked of"), Desk, 2.8);

			Desk.StartShow({.OpeningSeconds = 0.0});
			TestOpening(TEXT("Started"), Desk, 26.25);
			TestTrue(TEXT("It runs"), Desk.State().bIsPlaying);

			Play(Desk, 20.0);
			TestOpening(TEXT("After 20 s"), Desk, 6.25);

			Play(Desk, 6.75);
			TestShow(TEXT("After 26.75 s"), Desk, 0.5);
			TestEqual(TEXT("On the show's first beat"), Desk.State().Beat, 0.5 * Score::Tempo / 60.0, Millisecond);
		});

		It(TEXT("plays the opening in real time whatever the show's rate, which holds from the show's first beat on"), [this]() {
			for (const double Rate : {0.5, 2.0, 0.0})
			{
				FDesk Desk;
				Desk.SetTransport({.Seconds = 40.0, .Rate = Rate});
				Desk.StartShow({.OpeningSeconds = 0.0});
				Play(Desk, 10.0);
				TestOpening(*FString::Printf(TEXT("At a rate of %.1f"), Rate), Desk, 16.25);
				TestEqual(TEXT("At its own tempo"), Desk.State().Tempo, Score::Tempo);

				Play(Desk, 16.0);
				// One long frame over the hand-over: a quarter of a second of the opening, and as much of the show.
				Desk.Advance(0.5);
				TestShow(*FString::Printf(TEXT("After it at a rate of %.1f"), Rate), Desk, 0.25 * Rate);
				TestEqual(TEXT("At the show's tempo"), Desk.State().Tempo, Score::Tempo * Rate);
			}
		});

		It(TEXT("plays the show at once where it is asked for none, playing or held before"), [this]() {
			FDesk Desk;
			Desk.SetTransport({.Seconds = 40.0, .bIsPlaying = false});
			Desk.StartShow({});
			TestShow(TEXT("Started"), Desk, 0.0);
			Play(Desk, 1.0);
			TestShow(TEXT("After a second"), Desk, 1.0);
		});

		It(TEXT("starts the opening over where it is started again"), [this]() {
			FDesk Desk;
			Desk.StartShow({.OpeningSeconds = 0.0});
			Play(Desk, 12.0);
			Desk.StartShow({.OpeningSeconds = 0.0});
			TestOpening(TEXT("Again"), Desk, 26.25);
		});

		It(TEXT("has the announcement it was given go with that opening alone, and not with the show or the next opening"), [this]() {
			const FString Id = FString::ChrN(64, TEXT('a'));
			FDesk Desk;
			TestTrue(TEXT("None at launch"), Desk.Announcement().IsEmpty());

			Desk.StartShow({.OpeningSeconds = 0.0}, nullptr, Id);
			TestEqual(TEXT("In the opening"), FString(Desk.Announcement()), Id);

			Desk.StartShow({.OpeningSeconds = 0.0});
			TestTrue(TEXT("In an opening without one"), Desk.Announcement().IsEmpty());

			Desk.StartShow({.OpeningSeconds = 26.0}, nullptr, Id);
			Play(Desk, 0.5);
			TestTrue(TEXT("In the show after it"), Desk.Announcement().IsEmpty());

			Desk.StartShow({.OpeningSeconds = 0.0}, nullptr, Id);
			Desk.SetTransport({.Seconds = 40.0});
			TestTrue(TEXT("After a jump into the show"), Desk.Announcement().IsEmpty());
		});

		It(TEXT("waits at the opening's start until the viewer has been warned of the flashes"), [this]() {
			FDesk Desk;
			Desk.SetFlashes(Warned(false));
			Desk.StartShow({.OpeningSeconds = 0.0});
			Play(Desk, 2.0);
			TestOpening(TEXT("Not yet warned"), Desk, 26.25);
			TestFalse(TEXT("It stands"), Desk.State().bIsPlaying);

			Desk.SetFlashes(Warned(true));
			Play(Desk, 2.0);
			TestOpening(TEXT("Warned"), Desk, 24.25);

			Desk.SetFlashes(Warned(false));
			Play(Desk, 2.0);
			TestOpening(TEXT("Warned again on the way"), Desk, 24.25);
		});
	});

	Describe(TEXT("transport"), [this]() {
		It(TEXT("holds the opening where it is and plays it on from there"), [this]() {
			FDesk Desk;
			Desk.StartShow({.OpeningSeconds = 0.0});
			Play(Desk, 10.0);
			SetPlaying(Desk, false);
			Play(Desk, 3.0);
			TestOpening(TEXT("Held"), Desk, 16.25);
			TestFalse(TEXT("It stands"), Desk.State().bIsPlaying);

			SetPlaying(Desk, false);
			Play(Desk, 1.0);
			TestOpening(TEXT("Held again"), Desk, 16.25);

			SetPlaying(Desk, true);
			Play(Desk, 1.0);
			TestOpening(TEXT("Played on"), Desk, 15.25);

			SetPlaying(Desk, true);
			Play(Desk, 1.0);
			TestOpening(TEXT("Played on again"), Desk, 14.25);
		});

		It(TEXT("holds the show where it stands by a hold that comes after the hand-over, with the hit ringing on, and plays it on from there"), [this]() {
			FDesk Desk;
			Desk.StartShow({.OpeningSeconds = 26.0});
			Play(Desk, 0.5);
			SetPlaying(Desk, false);
			Play(Desk, 1.0);
			TestShow(TEXT("Held late"), Desk, 0.25);
			TestEqual(TEXT("The hit where it was"), Desk.Targets().Show.OpeningSeconds.Get(0.0), 26.5, Millisecond);

			SetPlaying(Desk, true);
			Play(Desk, 1.0);
			TestShow(TEXT("Played on"), Desk, 1.25);
			TestEqual(TEXT("The hit rings on"), Desk.Targets().Show.OpeningSeconds.Get(0.0), 27.5, Millisecond);
		});

		It(TEXT("keeps the rate it is given none beside, and takes a new one without a jump"), [this]() {
			FDesk Desk;
			Desk.SetTransport({.Seconds = 40.0, .Rate = 0.5});
			SetPlaying(Desk, false);
			SetPlaying(Desk, true);
			Desk.SetTransport({.Seconds = 30.0});
			Play(Desk, 1.0);
			TestShow(TEXT("At half the pace still"), Desk, 30.5);

			Desk.SetTransport({.Rate = 2.0});
			Play(Desk, 1.0);
			TestShow(TEXT("At twice the pace from there"), Desk, 32.5);
		});

		It(TEXT("leaves the opening for good with a jump to a moment of the show or to the next act"), [this]() {
			FDesk Desk;
			Desk.StartShow({.OpeningSeconds = 0.0});
			Play(Desk, 10.0);
			Desk.SetTransport({.Seconds = 30.0});
			TestShow(TEXT("Jumped"), Desk, 30.0);

			Desk.StartShow({.OpeningSeconds = 0.0});
			Play(Desk, 10.0);
			Desk.NextAct();
			TestShow(TEXT("The next act out of the opening is the first"), Desk, 1.25);
			Play(Desk, 1.0);
			TestShow(TEXT("Played on"), Desk, 2.25);
		});

		It(TEXT("ends the opening, and the hit that rings on in the show, by a jump to the show's start or to the loop's end, as by any other"), [this]() {
			for (const double Seconds : {0.0, 90.0})
			{
				for (const bool bIsPlaying : {true, false})
				{
					// In the opening, and in the show it has led into.
					for (const double From : {10.0, 26.25})
					{
						FDesk Desk;
						Desk.StartShow({.OpeningSeconds = From});
						Desk.SetTransport({.Seconds = Seconds, .bIsPlaying = bIsPlaying});
						const FString What = FString::Printf(TEXT("%.0f from %.2f, playing %d"), Seconds, From, bIsPlaying);
						TestShow(*What, Desk, 0.0);
						TestFalse(What + TEXT(": a hit rings"), Desk.Targets().Show.OpeningSeconds.IsSet());

						Play(Desk, 1.0);
						TestShow(*(What + TEXT(", a second on")), Desk, bIsPlaying ? 1.0 : 0.0);
					}
				}
			}
		});

		It(TEXT("plays no opening by a jump to the show's start, a hold, a resume or the loop starting over"), [this]() {
			FDesk Desk;
			Desk.SetTransport({.Seconds = 0.0});
			TestShow(TEXT("Jumped to the start"), Desk, 0.0);
			SetPlaying(Desk, false);
			SetPlaying(Desk, true);
			TestShow(TEXT("Held and resumed there"), Desk, 0.0);

			Desk.StartShow({.OpeningSeconds = Opening::LengthSeconds - 0.5});
			Play(Desk, 1.0);
			SetPlaying(Desk, false);
			SetPlaying(Desk, true);
			TestShow(TEXT("Held and resumed after it"), Desk, 0.5);

			Desk.SetTransport({.Seconds = 89.5});
			Play(Desk, 1.0);
			TestShow(TEXT("Started over"), Desk, 0.5);
		});
	});

	Describe(TEXT("skip"), [this]() {
		It(TEXT("ends the opening within a second, on the show's first beat"), [this]() {
			for (const double Played : {0.0, 9.0, 25.0})
			{
				FDesk Desk;
				Desk.StartShow({.OpeningSeconds = 0.0});
				Play(Desk, Played);
				Desk.SkipOpening();
				const double Left = Desk.State().OpeningSecondsLeft;
				TestTrue(FString::Printf(TEXT("%.2f s left"), Left), Left > 0.0 && Left < 1.0);

				Play(Desk, Left + 0.25);
				TestShow(*FString::Printf(TEXT("Skipped after %.0f s"), Played), Desk, 0.25);
			}
		});

		It(TEXT("puts nothing off that is nearer than that, and does nothing in the show"), [this]() {
			FDesk Desk;
			Desk.StartShow({.OpeningSeconds = 26.0});
			Desk.SkipOpening();
			TestOpening(TEXT("Nearly over"), Desk, 0.25);

			Desk.SetTransport({.Seconds = 30.0, .bIsPlaying = false});
			const uint64 Revision = Desk.Revision();
			Desk.SkipOpening();
			TestShow(TEXT("In the show"), Desk, 30.0);
			TestEqual(TEXT("Nothing changed"), Desk.Revision(), Revision);
		});

		It(TEXT("has an opening that stands give way to the show's first beat, standing, which a warned viewer then sees play"), [this]() {
			FDesk Desk;
			Desk.StartShow({.OpeningSeconds = 10.0});
			SetPlaying(Desk, false);
			Desk.SkipOpening();
			Play(Desk, 2.0);
			TestShow(TEXT("Held"), Desk, 0.0);

			FDesk Warning;
			Warning.SetFlashes(Warned(false));
			Warning.StartShow({.OpeningSeconds = 0.0});
			Warning.SkipOpening();
			Play(Warning, 2.0);
			TestShow(TEXT("Not yet warned"), Warning, 0.0);
			Warning.SetFlashes(Warned(true));
			Play(Warning, 2.0);
			TestShow(TEXT("Warned"), Warning, 2.0);
		});
	});

	It(TEXT("shows another name from where it stands on, and says when it is too late for one"), [this]() {
		FDesk Desk;
		const TSharedPtr<const FWallName> First = MakeShared<FWallName>();
		const TSharedPtr<const FWallName> Second = MakeShared<FWallName>();
		Desk.StartShow({.OpeningSeconds = 0.0}, First);
		TestTrue(TEXT("The name it was started with"), Desk.Frame().Show.Screens.OpeningName == First);

		const uint64 Revision = Desk.Revision();
		Desk.NameOpening(First);
		TestEqual(TEXT("Nothing changed with the same"), Desk.Revision(), Revision);

		SetPlaying(Desk, false);
		Desk.NameOpening(Second);
		TestTrue(TEXT("The other one, while it stands"), Desk.Frame().Show.Screens.OpeningName == Second);
		TestOpening(TEXT("Where it stood"), Desk, 26.25);

		Desk.StartShow({.OpeningSeconds = 18.8});
		TestFalse(TEXT("Due before it strikes"), Desk.IsNameDue());
		Play(Desk, 0.1);
		TestTrue(TEXT("Due as it does"), Desk.IsNameDue());
	});

	It(TEXT("has no name due where a skip, a jump or a start leads past the moment the opening would have played up to"), [this]() {
		FDesk Desk;
		Desk.StartShow({.OpeningSeconds = 0.0});
		Play(Desk, 1.0);
		Desk.SkipOpening();
		Play(Desk, 0.5);
		TestOpening(TEXT("Skipped"), Desk, 0.4);
		TestFalse(TEXT("Due after a skip"), Desk.IsNameDue());
		Play(Desk, 1.0);
		TestFalse(TEXT("Due in the show after it"), Desk.IsNameDue());

		Desk.StartShow({.OpeningSeconds = 20.0});
		Play(Desk, 0.5);
		TestFalse(TEXT("Due after a start beyond it"), Desk.IsNameDue());

		Desk.StartShow({.OpeningSeconds = 18.8});
		Play(Desk, 0.1);
		Desk.SetTransport({.Seconds = 30.0});
		TestFalse(TEXT("Due after a jump into the show"), Desk.IsNameDue());

		Desk.StartShow({.OpeningSeconds = 18.8});
		Play(Desk, 0.1);
		Desk.StartShow({.OpeningSeconds = 0.0});
		TestFalse(TEXT("Due in the next opening from its start"), Desk.IsNameDue());
	});

	It(TEXT("shows a moment the same played to and jumped to, in the opening and in the beats it rings on"), [this]() {
		TestReached(false);
	});

	It(TEXT("shows a moment before the hit the same played to and jumped to with softened flashes, which hang on what was lit before"), [this]() {
		TestReached(true);
	});

	DefineAtTheDesk();
}

void FDeskOpeningSpec::TestReached(const bool bIsSoftened)
{
	using namespace Perihelion;

	// A swell comes from where its step fell, and a step of a softened light is this much of its full light.
	const double Apart = bIsSoftened ? 0.01 : 0.001;
	FDesk Played;
	Played.SetFlashes(Softened(bIsSoftened));
	Played.StartShow({.OpeningSeconds = 0.0});
	double At = 0.0;

	// None in the two seconds after a cut: softened, the screens still swell to the picture they cut to.
	for (const double Moment : {4.0, 9.0, 16.5, 21.5, 24.0, 26.2, 26.3, 27.5, 31.0})
	{
		// A desk that jumps to a softened hit has no darkness behind it to swell from.
		if (bIsSoftened && Moment >= Opening::LengthSeconds)
		{
			break;
		}

		Play(Played, Moment - At);
		At = Moment;
		FDesk Jumped;
		Jumped.SetFlashes(Softened(bIsSoftened));
		Jumped.StartShow({.OpeningSeconds = Moment});
		const FShowFrame One = Played.Frame();
		const FShowFrame Other = Jumped.Frame();
		double Turned = 0.0;
		double Lit = 0.0;
		double Hung = 0.0;

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			Turned = FMath::Max3(Turned, FMath::Abs(One.Fixtures[Id].Pan - Other.Fixtures[Id].Pan), FMath::Abs(One.Fixtures[Id].Tilt - Other.Fixtures[Id].Tilt));
			Lit = FMath::Max(Lit, FMath::Abs(RigLights::Output(One.Fixtures[Id]) * One.Fixtures[Id].Flashed - RigLights::Output(Other.Fixtures[Id]) * Other.Fixtures[Id].Flashed));
		}

		for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
		{
			Hung = FMath::Max(Hung, FMath::Abs(One.Flown[Batten].Height - Other.Flown[Batten].Height));
		}

		TestTrue(FString::Printf(TEXT("%.1f s: heads turned %.4f degrees apart"), Moment, Turned), Turned < 0.05);
		TestTrue(FString::Printf(TEXT("%.1f s: heads lit %.5f apart"), Moment, Lit), Lit < Apart);
		TestTrue(FString::Printf(TEXT("%.1f s: battens %.4f m apart"), Moment, Hung), Hung < 0.01);
		TestEqual(FString::Printf(TEXT("%.1f s: the same strobes"), Moment), One.Strobes[24].Flashed * One.Strobes[24].Intensity, Other.Strobes[24].Flashed * Other.Strobes[24].Intensity, Apart);
		TestEqual(FString::Printf(TEXT("%.1f s: the same lines"), Moment), One.PixelTubes[40].Level * One.PixelTubes[40].Passed, Other.PixelTubes[40].Level * Other.PixelTubes[40].Passed, Apart);

		// A desk that plays shows the screens as its mechanics' last step found them, at most a
		// step before the moment, and one that jumps shows the moment's own. So the pictures are
		// compared at the moment the playing one shows, which may lie no further back than that.
		FShowFrame Pictured = Other;

		if (const TOptional<double> Shown = One.Show.Screens.OpeningBeat)
		{
			const double Behind = Moment - *Shown * 60.0 / Score::Tempo;
			TestTrue(FString::Printf(TEXT("%.1f s: the picture is %.4f s behind, a step of the mechanics at most"), Moment, Behind), Behind > -1e-9 && Behind < FDesk::MechanicsStepSeconds + 1e-9);

			if (Behind > 1e-9)
			{
				FDesk There;
				There.SetFlashes(Softened(bIsSoftened));
				There.StartShow({.OpeningSeconds = Moment - Behind});
				Pictured = There.Frame();
			}
		}

		for (int32 Group = 0; Group < PanelGroupCount; ++Group)
		{
			TestEqual(FString::Printf(TEXT("%.1f s: the same light of panel group %d"), Moment, Group), LightOf(One, Group), LightOf(Pictured, Group), Apart);
		}

		// By its colours too, where no swell stands between a picture and what is shown of it.
		TestTrue(FString::Printf(TEXT("%.1f s: the same picture"), Moment), bIsSoftened || One.Picture.Mean().Equals(Pictured.Picture.Mean(), 1e-4f));
	}
}

void FDeskOpeningSpec::DefineAtTheDesk()
{
	using namespace Perihelion;

	Describe(TEXT("programmer"), [this]() {
		It(TEXT("lies over the show from its first beat on and never over the opening"), [this]() {
			FPerihelionFixture Head;
			Head.Id = 7;
			Head.Parameters.Dimmer = FPerihelionNumbers::Hard(0.8);
			FPerihelionShowParameters Show;
			Show.Palette.Primary = FPerihelionColor::Hard(FLinearColor::Red);
			Show.Clock.Act = 4;
			FPerihelionTruss Rail;
			Rail.Index = 3;
			Rail.Parameters.Height = 17.0;
			FPerihelionTrusses Trusses;
			Trusses.Rails = {Rail};

			FDesk Desk;
			Desk.SetFixtures({{Head}});
			Desk.SetTrusses(Trusses);
			Desk.SetShow(Show);
			FDesk Untouched;

			for (FDesk* const Each : {&Desk, &Untouched})
			{
				Each->StartShow({.OpeningSeconds = 14.0});
				Play(*Each, 2.0);
			}

			const FShowFrame Held = Desk.Targets();
			const FShowFrame Bare = Untouched.Targets();
			TestEqual(TEXT("The head in the opening"), Held.Fixtures[7].Dimmer, Bare.Fixtures[7].Dimmer);
			TestTrue(TEXT("The palette in the opening"), Held.Show.Palette.Primary == Bare.Show.Palette.Primary);
			TestEqual(TEXT("The act in the opening"), Held.Show.Clock.Act, 0);
			TestEqual(TEXT("The rail in the opening"), Held.Rails[3].Height, Bare.Rails[3].Height);
			TestTrue(TEXT("It is held all the same"), Desk.State().FixturesSource == EPerihelionControlSource::Programmer);

			Play(Desk, 10.25 + 0.1);
			const FShowFrame First = Desk.Targets();
			TestEqual(TEXT("The head in the show"), First.Fixtures[7].Dimmer, 0.8, Millisecond);
			TestTrue(TEXT("The palette in the show"), First.Show.Palette.Primary.Equals(FLinearColor::Red));
			TestEqual(TEXT("The act in the show"), First.Show.Clock.Act, 4);
			TestEqual(TEXT("The rail in the show"), First.Rails[3].Height, 17.0, Millisecond);
		});
	});

	Describe(TEXT("limit on flicker"), [this]() {
		It(TEXT("leaves out nothing of the opening and of the hit it ends on, softened or not, however it is reached"), [this]() {
			for (const bool bIsSoftened : {false, true})
			{
				FDesk Desk;
				Desk.SetFlashes(Softened(bIsSoftened));
				Desk.StartShow({.OpeningSeconds = 0.0});
				bool bAreScreensHeldBack = false;

				for (int32 Frame = 0; Frame < 29 * 60; ++Frame)
				{
					Desk.Advance(FrameSeconds);
					bAreScreensHeldBack |= Desk.State().bAreScreensHeldBack;
				}

				TestEqual(FString::Printf(TEXT("Flashes left out, softened %d"), bIsSoftened), Desk.State().FlashesHeldBack, 0);
				TestFalse(FString::Printf(TEXT("Pictures held, softened %d"), bIsSoftened), bAreScreensHeldBack);
			}

			FDesk Skipped;
			Skipped.StartShow({.OpeningSeconds = 0.0});
			Play(Skipped, 14.0);
			Skipped.SkipOpening();
			Play(Skipped, 3.0);
			TestEqual(TEXT("Flashes left out, skipped"), Skipped.State().FlashesHeldBack, 0);
		});

		It(TEXT("lets the hit strike the hall once, and softened swell where it would flash"), [this]() {
			// By how much of its full light a step must brighten a light that counts as struck, and by how much a
			// struck one swells in a second where the flashes are softened, both of the brightest picture's light.
			constexpr double Strike = 0.1 * 1.39;
			constexpr double SwellASecond = 0.2 * 1.39;
			// The most a softened flash gives at once, half the swing that counts as a flash.
			constexpr double Glimmer = 0.05 * 1.39;
			TStaticArray<bool, PanelGroupCount> IsStruck(InPlace, false);

			for (const bool bIsSoftened : {false, true})
			{
				FDesk Desk;
				Desk.SetFlashes(Softened(bIsSoftened));
				Desk.StartShow({.OpeningSeconds = 26.0});
				double Brightest = 0.0;
				TStaticArray<double, PanelGroupCount> Before(InPlace, 0.0);
				TStaticArray<double, PanelGroupCount> Risen(InPlace, 0.0);
				TStaticArray<double, PanelGroupCount> Most(InPlace, 0.0);

				// Up to the show's second beat, whose own pulse lifts the pictures again.
				for (int32 Frame = 0; Frame < 42; ++Frame)
				{
					Desk.Advance(FrameSeconds);
					const FShowFrame Shown = Desk.Frame();
					const FStrobeState& Strobe = Shown.Strobes[24];
					Brightest = FMath::Max(Brightest, Strobe.Intensity * Strobe.Flashed);

					for (int32 Group = 0; Group < PanelGroupCount; ++Group)
					{
						const double Light = LightOf(Shown, Group);
						Risen[Group] = FMath::Max(Risen[Group], Light - Before[Group]);
						Most[Group] = FMath::Max(Most[Group], Light);
						Before[Group] = Light;
					}
				}

				TestTrue(FString::Printf(TEXT("%.3f of full, softened %d"), Brightest, bIsSoftened), bIsSoftened ? Brightest > 0.0 && Brightest < 0.2 : Brightest > 0.5);

				for (int32 Group = 0; Group < PanelGroupCount; ++Group)
				{
					IsStruck[Group] |= !bIsSoftened && Risen[Group] > Strike;
					TestTrue(FString::Printf(TEXT("Panel group %d gives light, softened %d"), Group, bIsSoftened), Most[Group] > 0.0);

					if (bIsSoftened)
					{
						// The hit's front reaches a group with a glimmer, which is no strike, before the swell.
						const double Bound = IsStruck[Group] ? Glimmer : Strike;
						TestTrue(FString::Printf(TEXT("Panel group %d softened: %.4f in a frame, %.4f at most"), Group, Risen[Group], Bound), Risen[Group] <= Bound);
						TestTrue(FString::Printf(TEXT("Panel group %d softened: %.4f by the second beat"), Group, Most[Group]), !IsStruck[Group] || Most[Group] <= SwellASecond * 60.0 / Score::Tempo + 0.25 * Strike);
					}
				}
			}

			TestTrue(TEXT("The hit strikes the wall"), IsStruck[FPanelsLight::PlaceOf(EPerihelionScreenSurfaces::Wall)]);
		});

		It(TEXT("tells in the opening whether it will leave out a flash of the show's first seconds, the hit among them, and does"), [this]() {
			int32 Told = 0;

			// The front of the hit runs out for half a second, and
			// at 1.5 and at 2 a second a flash falls into that time.
			for (const double Rate : {0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0})
			{
				for (const double From : {0.0, 20.0, 26.0})
				{
					FPerihelionStrobes Flashing;
					FPerihelionStrobe& Field = Flashing.Strobes.AddDefaulted_GetRef();
					Field.Parameters.Intensity = 1.0;
					Field.Parameters.Mode = EPerihelionStrobeMode::Flash;
					Field.Parameters.Rate = Rate;
					FDesk Desk;
					Desk.StartShow({.OpeningSeconds = From});
					Desk.SetStrobes(Flashing);
					Desk.AwaitForecast();
					const bool bIsTold = Desk.State().FlashForecast == EPerihelionFlashForecast::SomeHeldBack;
					Play(Desk, Opening::LengthSeconds - From + 4.9);
					const bool bIsHeldBack = Desk.State().FlashesHeldBack > 0;
					Told += bIsTold ? 1 : 0;
					AddInfo(FString::Printf(TEXT("%.1f a second from %.0f s: told %d, held back %d"), Rate, From, bIsTold, Desk.State().FlashesHeldBack));
					TestEqual(FString::Printf(TEXT("%.1f a second, asked %.0f s into the opening"), Rate, From), bIsTold, bIsHeldBack);
				}
			}

			TestTrue(TEXT("Some are held back"), Told > 0);
		});

		It(TEXT("counts the hit among the flashes five seconds may have: behind it a field loses its eleventh flash, and without it none before its twelfth"), [this]() {
			// As often as two flashes may follow each other for a while, which is more often than five seconds hold.
			FPerihelionStrobes Flashing;
			FPerihelionStrobe& Field = Flashing.Strobes.AddDefaulted_GetRef();
			Field.Parameters.Intensity = 1.0;
			Field.Parameters.Mode = EPerihelionStrobeMode::Flash;
			Field.Parameters.Rate = 2.5;

			// The heads, the pixel lines and the flames stay dark, so the screens and the field are all that strikes.
			FPerihelionShowParameters Unfired;
			Unfired.Effects.FlameLevel = 0.0;
			FPerihelionFixtures Dark;

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				FPerihelionFixture& Head = Dark.Fixtures.AddDefaulted_GetRef();
				Head.Id = Id;
				Head.Parameters.Dimmer = FPerihelionNumbers::Hard(0.0);
			}

			FPerihelionPixelLines Unlit;
			Unlit.Lines.AddDefaulted_GetRef().Parameters.Level = 0.0;

			// The field flashes from this long after the show's first beat, when the hit has died down. Its eleventh
			// flash is the twelfth within five seconds of the hit, and by itself its twelfth is the first too many.
			constexpr double First = 0.8;
			constexpr double BeforeHit = 0.2;
			constexpr double PastEleventh = First + 4.1;

			for (const bool bHasOpening : {false, true})
			{
				FDesk Desk;
				Desk.SetShow(Unfired);
				Desk.SetFixtures(Dark);
				Desk.SetPixelLines(Unlit);
				Desk.StartShow(bHasOpening ? FShowMoment{.OpeningSeconds = Opening::LengthSeconds - BeforeHit} : FShowMoment{});
				Play(Desk, (bHasOpening ? BeforeHit : 0.0) + First);

				Desk.SetStrobes(Flashing);
				Play(Desk, PastEleventh - Desk.State().Seconds);
				TestEqual(FString::Printf(TEXT("Held back, with the hit %d: %d"), bHasOpening, Desk.State().FlashesHeldBack), Desk.State().FlashesHeldBack > 0, bHasOpening);
			}
		});

		It(TEXT("tells of a flash that the hit alone leaves no room for, and no more of it once the show has come round to its beginning"), [this]() {
			// Two flashes a second pass by themselves: neither too close nor too many in any second or five.
			FPerihelionStrobes Flashing;
			FPerihelionStrobe& Field = Flashing.Strobes.AddDefaulted_GetRef();
			Field.Parameters.Intensity = 1.0;
			Field.Parameters.Mode = EPerihelionStrobeMode::Flash;
			Field.Parameters.Rate = 2.0;

			// A picture that moves, so that the look ahead draws the pictures to come, and that is too dim to strike.
			FPerihelionScreenUse Turning;
			Turning.Surfaces = EPerihelionScreenSurfaces::Booth;
			FPerihelionScreenLayer& Layer = Turning.Layers.AddDefaulted_GetRef();
			Layer.Name = TEXT("Tunnel");
			Layer.Generator = EPerihelionScreenGenerator::Tunnel;
			Layer.Level = FPerihelionNumbers::Hard(0.05);

			// One flash falls this long after the show's first beat, as the hit still burns.
			constexpr double AfterHit = 0.3;
			constexpr double BeforeHit = 0.5 - AfterHit;
			FDesk Desk;
			Desk.SetScreens({{Turning}});
			Desk.StartShow({.OpeningSeconds = Opening::LengthSeconds - BeforeHit});
			Desk.SetStrobes(Flashing);
			Desk.AwaitForecast();
			TestTrue(TEXT("Told before the hit"), Desk.State().FlashForecast == EPerihelionFlashForecast::SomeHeldBack);

			Play(Desk, BeforeHit + Score::LoopSeconds + AfterHit);
			TestEqual(TEXT("Come round to"), Desk.State().Seconds, AfterHit, 0.001);
			Desk.SetStrobes(Flashing);
			Desk.AwaitForecast();
			TestTrue(TEXT("Not told where the show begins without the hit"), Desk.State().FlashForecast == EPerihelionFlashForecast::NoneHeldBack);
		});
	});
}

#endif

#include "Misc/AutomationTest.h"

#include "Score.h"
#include "Score/LoadedScore.h"
#include "ScoreExamples.h"
#include "Stage/Desk.h"
#include "Stage/ShowPart.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * A show of several parts on the desk: how one goes over into the next, what the stage shows between
 * two of them, and that a moment of a later part is the same played to and jumped to.
 */
BEGIN_DEFINE_SPEC(FDeskPartsSpec, "Perihelion.DeskParts", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * How long a frame of the picture lasts, seconds.
 */
static constexpr double Frame = 1.0 / 60.0;

/**
 * The end of the first part's sound, seconds: between two of the desk's steps and two frames of the picture.
 */
static constexpr double FirstEndsAt = 5.0123;

/**
 * The first part: the built-in score for a little over five seconds.
 */
static Perihelion::FShowPart First()
{
	return {.Score = Perihelion::Score::BuiltIn(), .ForSeconds = FirstEndsAt};
}

/**
 * A part that follows: a loaded score, entered at a moment of it.
 */
static Perihelion::FShowPart Next(const double EntersAt = 0.5)
{
	const TSharedRef<const Perihelion::FLoadedScore> Score = Perihelion::ScoreExamples::LoadPair(TEXT("moments"));

	return {.Score = Score, .ForSeconds = Score->LengthSeconds(), .EntersAt = EntersAt};
}

/**
 * A desk that plays the first part from a moment of it on, with another after it.
 */
static TSharedRef<Perihelion::FDesk> Playing(const double From, const double PauseSeconds, const TOptional<Perihelion::FShowPart>& Following)
{
	const TSharedRef<Perihelion::FDesk> Desk = MakeShared<Perihelion::FDesk>();
	Desk->PlayScore(First());
	Desk->FollowWith(Perihelion::FFollowing{.PauseSeconds = PauseSeconds, .Part = Following});
	Desk->SetTransport({.Seconds = From, .bIsPlaying = true});

	return Desk;
}

/**
 * Plays a desk on.
 */
static void Run(Perihelion::FDesk& Desk, const double Seconds)
{
	for (int32 Index = 0; Index < FMath::RoundToInt32(Seconds / Frame); ++Index)
	{
		Desk.Advance(Frame);
	}
}

/**
 * The brightest dimmer of the rig.
 */
static double Brightest(const Perihelion::FDesk& Desk)
{
	double Most = 0.0;
	const Perihelion::FShowFrame Shown = Desk.Frame();

	for (const Perihelion::FFixtureState& Head : Shown.Fixtures)
	{
		Most = FMath::Max(Most, Head.Dimmer);
	}

	return Most;
}

END_DEFINE_SPEC(FDeskPartsSpec)

void FDeskPartsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("goes over into the next part where the sound of the one before ends, between two frames"), [this]() {
		const TSharedRef<FDesk> Desk = Playing(4.0, 0.0, Next());
		const uint32 Jumps = Desk->Jumps();
		Run(*Desk, 2.0);

		TestEqual(TEXT("How often it went over"), Desk->Turns(), 1U);
		TestEqual(TEXT("It is no jump, so the sound plays on"), Desk->Jumps(), Jumps);
		TestEqual(TEXT("The moment of the next part, seconds"), Desk->Seconds(), 0.5 + 6.0 - FirstEndsAt, 1e-6);
		TestEqual(TEXT("How long that part is, seconds"), Desk->State().LengthSeconds, Next().Score->LengthSeconds(), 1e-9);
		TestTrue(TEXT("It plays"), Desk->State().bIsPlaying);
		TestTrue(TEXT("It is the show"), Desk->State().Phase == EPerihelionPhase::Show);
	});

	It(TEXT("stands dark for a pause between two parts, and plays on by itself after it"), [this]() {
		const TSharedRef<FDesk> Desk = Playing(4.0, 3.0, Next());
		Run(*Desk, 1.5);

		TestTrue(TEXT("It is a pause"), Desk->State().Phase == EPerihelionPhase::Pause);
		TestTrue(TEXT("The transport plays"), Desk->State().bIsPlaying);
		TestEqual(TEXT("How long ago the part ended, seconds"), Desk->Now().OverSeconds, 5.5 - FirstEndsAt, 1e-6);
		TestEqual(TEXT("No head shines"), Brightest(*Desk), 0.0);

		Run(*Desk, 3.0);
		TestTrue(TEXT("The show goes on"), Desk->State().Phase == EPerihelionPhase::Show);
		TestEqual(TEXT("The moment of the next part, seconds"), Desk->Seconds(), 0.5 + 8.5 - FirstEndsAt - 3.0, 1e-6);
	});

	It(TEXT("stands still in a pause while it is held, and ends it in time once it plays on"), [this]() {
		const TSharedRef<FDesk> Desk = Playing(4.0, 3.0, Next());
		Run(*Desk, 1.5);
		const double Before = Desk->Now().OverSeconds;
		Desk->SetTransport({.bIsPlaying = false});
		Run(*Desk, 10.0);
		TestTrue(TEXT("It is still the pause"), Desk->State().Phase == EPerihelionPhase::Pause);
		TestEqual(TEXT("At the same moment, seconds"), Desk->Now().OverSeconds, Before, 1e-9);

		Desk->SetTransport({.bIsPlaying = true});
		Run(*Desk, 3.0);
		TestEqual(TEXT("The moment of the next part, seconds"), Desk->Seconds(), 0.5 + Before, 1e-6);
	});

	It(TEXT("waits in the dark for a part that is not ready, and begins it at its first moment"), [this]() {
		const TSharedRef<FDesk> Desk = Playing(4.0, 0.5, {});
		Run(*Desk, 4.0);
		TestTrue(TEXT("It is a pause"), Desk->State().Phase == EPerihelionPhase::Pause);

		Desk->FollowWith(FFollowing{.PauseSeconds = 0.5, .Part = Next()});
		Desk->Advance(Frame);
		TestEqual(TEXT("The moment of the next part, seconds"), Desk->Seconds(), 0.5, 1e-9);
	});

	It(TEXT("is over where nothing follows any more, in a pause too"), [this]() {
		const TSharedRef<FDesk> Desk = Playing(4.0, 3.0, Next());
		Run(*Desk, 1.5);
		Desk->FollowWith({});
		TestTrue(TEXT("It is over"), Desk->State().Phase == EPerihelionPhase::Over);
		TestFalse(TEXT("The transport stands"), Desk->State().bIsPlaying);
	});

	It(TEXT("shows a moment of a later part the same played to and jumped to"), [this]() {
		for (const double After : {0.0, 0.3, 2.0, 7.0})
		{
			const TSharedRef<FDesk> Played = Playing(4.0, 0.0, Next());

			while (Played->Turns() == 0 || Played->Seconds() < 0.5 + After)
			{
				Played->Advance(Frame);
			}

			const double Moment = Played->Seconds();
			const TSharedRef<FDesk> Jumped = MakeShared<FDesk>();
			Jumped->PlayPart(Next(), {.Seconds = Moment, .bIsPlaying = true});
			TestEqual(TEXT("The moment, seconds"), Jumped->Seconds(), Moment, 1e-9);
			const FShowFrame One = Played->Frame();
			const FShowFrame Other = Jumped->Frame();
			double Furthest = 0.0;
			double Brighter = 0.0;

			for (int32 Id = 0; Id < One.Fixtures.Num(); ++Id)
			{
				Furthest = FMath::Max3(Furthest, FMath::Abs(One.Fixtures[Id].Pan - Other.Fixtures[Id].Pan), FMath::Abs(One.Fixtures[Id].Tilt - Other.Fixtures[Id].Tilt));
				Brighter = FMath::Max(Brighter, FMath::Abs(One.Fixtures[Id].Dimmer - Other.Fixtures[Id].Dimmer));
			}

			TestTrue(FString::Printf(TEXT("%.1f s in, every head aims within a tenth of a degree: %.4f"), After, Furthest), Furthest < 0.1);
			TestTrue(FString::Printf(TEXT("%.1f s in, every head is as bright: %.5f"), After, Brighter), Brighter < 1.0 / 255.0);
		}
	});

	It(TEXT("keeps what the programmer holds over the change, and shows none of it in a pause"), [this]() {
		const TSharedRef<FDesk> Desk = Playing(4.0, 2.0, Next());
		FPerihelionFixture Entry;
		Entry.Id = 7;
		Entry.Parameters.Dimmer = FPerihelionNumbers::Hard(0.75);
		Desk->SetFixtures({.Fixtures = {Entry}});
		Run(*Desk, 0.5);
		TestEqual(TEXT("Held in the first part"), Desk->Frame().Fixtures[7].Dimmer, 0.75, 0.01);
		Run(*Desk, 1.5);
		TestEqual(TEXT("Dark in the pause"), Desk->Frame().Fixtures[7].Dimmer, 0.0, 1e-9);
		Run(*Desk, 2.0);
		TestEqual(TEXT("Went over"), Desk->Turns(), 1U);
		TestEqual(TEXT("Held in the next"), Desk->Frame().Fixtures[7].Dimmer, 0.75, 0.01);
		TestTrue(TEXT("And said so"), Desk->State().FixturesSource == EPerihelionControlSource::Programmer);
	});

	It(TEXT("plays a part that is shorter than a step of a fast show to its end, and no further"), [this]() {
		const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
		FShowPart Short = First();
		Short.ForSeconds = 1.0;
		Short.EntersAt = 0.0;
		Desk->PlayScore(First());
		Desk->FollowWith(FFollowing{.Part = Short});
		Desk->SetTransport({.Seconds = 5.0, .bIsPlaying = true, .Rate = 8.0});
		Desk->Advance(0.5);
		TestEqual(TEXT("It went over once"), Desk->Turns(), 1U);
		TestTrue(TEXT("And still plays, for what follows that one"), Desk->State().bIsPlaying);
	});

	It(TEXT("has an act after the moment only where there is time to come into it"), [this]() {
		// The built-in score begins again at 90 s, and its next act is entered a little later than it begins.
		for (const double Seconds : {91.0, 92.0})
		{
			const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
			Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = Seconds});
			Desk->SetTransport({.Seconds = 80.0, .bIsPlaying = false});
			const bool bHasAct = Desk->HasActAfter();
			TestEqual(FString::Printf(TEXT("Whether one comes in %.0f s"), Seconds), bHasAct, Seconds > 90.0 + FDesk::NextActEntrySeconds);
			Desk->NextAct();
			TestEqual(FString::Printf(TEXT("Whether the next act lies ahead in %.0f s"), Seconds), Desk->Seconds() > 80.0, bHasAct);
		}
	});
}

#endif

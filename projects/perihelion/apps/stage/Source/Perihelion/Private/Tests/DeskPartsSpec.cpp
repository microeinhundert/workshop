#include "Misc/AutomationTest.h"

#include "Score.h"
#include "Score/LoadedScore.h"
#include "ScoreExamples.h"
#include "Stage/CraneFlight.h"
#include "Stage/Desk.h"
#include "Stage/Playback.h"
#include "Stage/ShowPart.h"
#include "StageHaze.h"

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

/**
 * A part over the whole of the short example, whose jets and confetti fire at its eighth second and whose
 * smoke columns run up to it, entered at its start where it follows another.
 */
static Perihelion::FShowPart Firing(const bool bDoesFollow)
{
	const TSharedRef<const Perihelion::FLoadedScore> Score = Perihelion::ScoreExamples::LoadPair(TEXT("short"));

	return {.Score = Score, .ForSeconds = Score->LengthSeconds(), .EntersAt = bDoesFollow ? 0.0 : TOptional<double>()};
}

/**
 * How far the hall's air moved on between two frames, seconds: by less than half its round.
 */
static double AirBetween(const Perihelion::FShowFrame& Before, const Perihelion::FShowFrame& After)
{
	const double Round = Perihelion::StageAirLayout::AirLoopSeconds;
	const double Way = After.AirSeconds - Before.AirSeconds;

	return Way - Round * FMath::RoundToDouble(Way / Round);
}

/**
 * Plays a desk on, and expects the air to move with the show in every frame and the crane no faster than its arm goes.
 * What was done to the desk since a frame and a place of the camera were taken counts as its first move.
 */
void TestGoesOn(const FString& What, Perihelion::FDesk& Desk, const double Seconds, Perihelion::FShowFrame Before, FVector Camera)
{
	double Least = TNumericLimits<double>::Max();
	double Most = -TNumericLimits<double>::Max();
	double Furthest = 0.0;

	for (int32 Index = 0; Index < FMath::RoundToInt32(Seconds / Frame); ++Index)
	{
		Desk.Advance(Frame);
		Perihelion::FShowFrame Here = Desk.Frame();
		Least = FMath::Min(Least, AirBetween(Before, Here));
		Most = FMath::Max(Most, AirBetween(Before, Here));
		Furthest = FMath::Max(Furthest, FVector::Dist(Camera, Desk.Crane().Position));
		Camera = Desk.Crane().Position;
		Before = MoveTemp(Here);
	}

	TestEqual(What + TEXT(": the least the air moves in a frame, seconds"), Least, Frame, 1e-6);
	TestEqual(What + TEXT(": the most"), Most, Frame, 1e-6);
	TestTrue(FString::Printf(TEXT("%s: the crane goes at %.2f m/s at most"), *What, Furthest / Frame), Furthest / Frame <= 2.2);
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

	It(TEXT("has the air and the crane go on over a change of part, with a pause and without one"), [this]() {
		for (const double PauseSeconds : {0.0, 3.0})
		{
			const TSharedRef<FDesk> Desk = Playing(4.0, PauseSeconds, Next());
			TestGoesOn(FString::Printf(TEXT("With a pause of %.0f s"), PauseSeconds), *Desk, 12.0, Desk->Frame(), Desk->Crane().Position);
			TestEqual(TEXT("It went over"), Desk->Turns(), 1U);
			TestEqual(TEXT("The second of the whole show"), Desk->AmbientSeconds(), 16.0, 1e-6);
		}
	});

	It(TEXT("holds the air while the stage waits for a part that is late, and has it go on from there"), [this]() {
		const TSharedRef<FDesk> Desk = Playing(4.0, 0.5, {});
		Run(*Desk, 4.0);
		TestEqual(TEXT("It waits at the end of the pause, seconds of the show"), Desk->AmbientSeconds(), FirstEndsAt + 0.5, 1e-6);

		Desk->FollowWith(FFollowing{.PauseSeconds = 0.5, .Part = Next()});
		Desk->Advance(Frame);
		TestEqual(TEXT("And goes on from there"), Desk->AmbientSeconds(), FirstEndsAt + 0.5, 1e-6);
		Run(*Desk, 1.0);
		TestEqual(TEXT("With the show"), Desk->AmbientSeconds(), FirstEndsAt + 1.5, 1e-6);
	});

	It(TEXT("runs the air on through the opening and past every round of it"), [this]() {
		const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
		Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 211.0});
		Desk->SetFlashes({.bIsWarningGiven = true});

		for (const double Seconds : {0.0, 90.0, 180.0})
		{
			Desk->StartShow({.OpeningSeconds = Opening::LengthSeconds + Seconds - 0.5 * Frame});
			const FShowFrame Before = Desk->Frame();
			Desk->Advance(Frame);
			const FShowFrame After = Desk->Frame();
			TestTrue(TEXT("The air is in its round"), Before.AirSeconds >= 0.0 && Before.AirSeconds < StageAirLayout::AirLoopSeconds);
			TestEqual(FString::Printf(TEXT("How far it moves over %.0f s, seconds"), Seconds), AirBetween(Before, After), Frame, 1e-6);
			TestEqual(TEXT("It is at its first moment there"), After.AirSeconds, 0.5 * Frame, 1e-6);
		}
	});

	It(TEXT("keeps the air and the crane where they are when the Score changes in the opening"), [this]() {
		const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
		Desk->SetFlashes({.bIsWarningGiven = true});
		Desk->StartShow({.OpeningSeconds = 10.0});
		const FShowFrame Before = Desk->Frame();
		const FCranePose Crane = Desk->Crane();
		Desk->PlayScore(Firing(false));
		TestTrue(TEXT("It is still the opening"), Desk->Now().IsOpening());
		TestEqual(TEXT("The air stays, seconds"), AirBetween(Before, Desk->Frame()), 0.0, 1e-9);
		TestEqual(TEXT("It counts back from the first beat, seconds"), Desk->AmbientSeconds(), 10.0 - Opening::LengthSeconds, 1e-9);
		TestTrue(TEXT("The crane stays"), Desk->Crane().Position.Equals(Crane.Position, 1e-6));
		TestEqual(TEXT("Its head too, degrees"), Desk->Crane().Pan, Crane.Pan, 1e-6);
	});

	It(TEXT("has the air and the crane at a moment of a later part the same played to and jumped to"), [this]() {
		const TSharedRef<FDesk> Played = Playing(4.0, 0.0, Next());
		Run(*Played, 9.0);
		FShowPart Part = Next();
		Part.StartsAt = FirstEndsAt - 0.5;
		const TSharedRef<FDesk> Jumped = MakeShared<FDesk>();
		Jumped->PlayPart(Part, {.Seconds = Played->Seconds(), .bIsPlaying = true});
		TestEqual(TEXT("The air, seconds"), Jumped->Frame().AirSeconds, Played->Frame().AirSeconds, 1e-6);
		TestTrue(TEXT("The crane"), Jumped->Crane().Position.Equals(Played->Crane().Position, 1e-6));
		TestEqual(TEXT("Its head, degrees"), Jumped->Crane().Pan, Played->Crane().Pan, 1e-6);
	});

	It(TEXT("leaves the fog, the smoke and the confetti of a part in the air of the next, until they fire there or the show jumps"), [this]() {
		for (const double PauseSeconds : {0.0, 2.0})
		{
			const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
			Desk->PlayScore(Firing(false));
			Desk->FollowWith(FFollowing{.PauseSeconds = PauseSeconds, .Part = Firing(true)});
			Desk->SetTransport({.Seconds = 5.0, .bIsPlaying = true});
			FEffectDevicesState Before;

			while (Desk->Turns() == 0)
			{
				Before = Desk->Frame().Show.Effects.Devices;
				Desk->Advance(Frame);
			}

			const FEffectDevicesState After = Desk->Frame().Show.Effects.Devices;
			TestTrue(TEXT("The cannons had fired"), Before.Confetti.Shot.bHasFired);
			TestEqual(TEXT("The confetti falls on, seconds since it was fired"), After.Confetti.Shot.SinceFiredSeconds, Before.Confetti.Shot.SinceFiredSeconds + Frame, 1e-3);
			TestEqual(TEXT("As many pieces of it"), After.Confetti.Pieces, Before.Confetti.Pieces);
			TestEqual(TEXT("A jet's fog hangs on"), After.Co2Jets[0].Shot.SinceFiredSeconds, Before.Co2Jets[0].Shot.SinceFiredSeconds + Frame, 1e-3);
			int32 Smoking = 0;

			for (int32 Machine = 0; Machine < SmokeMachineCount; ++Machine)
			{
				const FDeviceShot& Left = Before.SmokeMachines[Machine].Shot;
				const FSmokeMachineState& Here = After.SmokeMachines[Machine];

				if (Left.bHasFired)
				{
					// One that fires at the next part's first beat has it as the shot before.
					const FDeviceShot& Hanging = Here.Shot.SinceFiredSeconds < 1.0 ? Here.Earlier : Here.Shot;
					++Smoking;
					TestTrue(FString::Printf(TEXT("The smoke of machine %d hangs on"), Machine), Hanging.bHasFired);
					TestEqual(FString::Printf(TEXT("Seconds since machine %d fired"), Machine), Hanging.SinceFiredSeconds, Left.SinceFiredSeconds + Frame, 1e-3);
				}
			}

			TestTrue(TEXT("There was smoke"), Smoking > 0);

			while (Desk->Seconds() < 9.0)
			{
				Desk->Advance(Frame);
			}

			const FConfettiState Cannons = Desk->Frame().Show.Effects.Devices.Confetti;
			TestEqual(TEXT("The next part's own shot, seconds ago"), Cannons.Shot.SinceFiredSeconds, Desk->Seconds() - 8.0, 1e-3);
			TestTrue(TEXT("The one left in the air is the one before it"), Cannons.Earlier.bHasFired && Cannons.Earlier.SinceFiredSeconds > 10.0);

			Desk->SetTransport({.Seconds = 4.0});
			TestFalse(TEXT("A jump clears the air of it"), Desk->Frame().Show.Effects.Devices.Confetti.Shot.bHasFired);
		}
	});

	It(TEXT("has the air and the crane go on where another Score comes in while the show plays, and over the change after it"), [this]() {
		// Its arm is on its way at any of these moments of the built-in score, and has no time left to come home.
		for (const double Seconds : {5.0, 20.0, 36.0})
		{
			const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
			Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 40.0, .StartsAt = 211.5});
			Desk->FollowWith(FFollowing{.Part = Firing(true)});
			Desk->SetTransport({.Seconds = Seconds, .bIsPlaying = true});
			const FShowFrame Before = Desk->Frame();
			const FVector Camera = Desk->Crane().Position;
			FShowPart Other = Next();
			Other.EntersAt.Reset();
			Desk->PlayScore(Other);
			TestEqual(TEXT("The moment stays, seconds"), Desk->Seconds(), Seconds, 1e-9);
			TestGoesOn(FString::Printf(TEXT("Changed at %.0f s"), Seconds), *Desk, 50.0 - Seconds, Before, Camera);
			TestEqual(TEXT("It went over"), Desk->Turns(), 1U);

			Desk->SetTransport({.Seconds = 1.0});
			TestTrue(TEXT("A jump has the crane where the part alone has it"), Desk->Crane().Position.Equals(FPlayback(Firing(true)).CraneAt({.Seconds = 1.0}).Position, 0.1));
		}
	});

	It(TEXT("has the air and the crane go on into the next rounds of the built-in score once its track is gone"), [this]() {
		for (const double Seconds : {60.0, 86.0, 95.0})
		{
			const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
			Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 100.0, .StartsAt = 211.5});
			Desk->SetTransport({.Seconds = Seconds, .bIsPlaying = true});
			const FShowFrame Before = Desk->Frame();
			const FVector Camera = Desk->Crane().Position;
			Desk->PlayScore({.Score = Score::BuiltIn()});
			TestGoesOn(FString::Printf(TEXT("Gone at %.0f s"), Seconds), *Desk, 50.0, Before, Camera);
		}
	});

	It(TEXT("keeps the air and the crane where they are when another track is loaded in the dark after the show"), [this]() {
		const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
		Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 60.0, .StartsAt = 211.5});
		Desk->SetTransport({.Seconds = 59.0, .bIsPlaying = true});
		Run(*Desk, 3.0);
		TestTrue(TEXT("It is over"), Desk->Now().IsOver());
		const FShowFrame Before = Desk->Frame();
		const FVector Camera = Desk->Crane().Position;
		Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 211.0});
		TestGoesOn(TEXT("In the dark"), *Desk, 10.0, Before, Camera);
		TestTrue(TEXT("The crane holds"), Desk->Crane().Position.Equals(Camera, 0.1));

		Desk->PlayPart({.Score = Score::BuiltIn(), .ForSeconds = 211.0}, {.Seconds = 30.0, .bIsPlaying = false});
		TestEqual(TEXT("A start counts anew, seconds"), Desk->AmbientSeconds(), 30.0, 1e-9);
		TestTrue(TEXT("And so does the crane"), Desk->Crane().Position.Equals(FCraneFlight::OverBuiltIn(30.0).Position, 1e-6));
	});

	It(TEXT("has the crane end its way where the Score of the track before comes in anew in a pause, with its sound elsewhere"), [this]() {
		const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
		Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 60.0});
		Desk->FollowWith(FFollowing{.PauseSeconds = 4.0, .Part = Firing(true)});
		Desk->SetTransport({.Seconds = 36.0, .bIsPlaying = true});
		// The arm is in the middle of its way there, and this part ends before it lands.
		Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 38.0});
		Run(*Desk, 3.0);
		TestTrue(TEXT("It is the pause"), Desk->Now().IsPause());
		const FShowFrame Before = Desk->Frame();
		const FVector Camera = Desk->Crane().Position;
		Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 40.0});
		TestGoesOn(TEXT("Changed in the pause"), *Desk, 12.0, Before, Camera);
		TestEqual(TEXT("It went over"), Desk->Turns(), 1U);
	});

	It(TEXT("keeps a frozen dark stage as it is over a command after another track was loaded"), [this]() {
		const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
		Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 60.0, .StartsAt = 211.5});
		Desk->SetTransport({.Seconds = 59.0, .bIsPlaying = true});
		Run(*Desk, 3.0);
		Desk->Freeze();
		Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 100.0});
		const double Air = Desk->AmbientSeconds();
		const FVector Camera = Desk->Crane().Position;
		Desk->SetWorkingLight(0.5);
		TestEqual(TEXT("The air, seconds"), Desk->AmbientSeconds(), Air, 1e-9);
		TestTrue(TEXT("The crane"), Desk->Crane().Position.Equals(Camera, 1e-6));
	});

	It(TEXT("counts a later part that is jumped to from where the show has it, whatever went on from before"), [this]() {
		const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
		Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 60.0, .StartsAt = 500.0});
		Desk->SetTransport({.Seconds = 36.0, .bIsPlaying = true});
		Desk->PlayScore({.Score = Score::BuiltIn(), .ForSeconds = 40.0});
		Desk->FollowWith(FFollowing{.Part = Firing(true)});
		TestGoesOn(TEXT("Over the change"), *Desk, 8.0, Desk->Frame(), Desk->Crane().Position);
		TestEqual(TEXT("It went over"), Desk->Turns(), 1U);
		TestEqual(TEXT("The count goes on, seconds"), Desk->AmbientSeconds(), 544.0, 1e-6);

		Desk->SetTransport({.Seconds = 1.0});
		TestEqual(TEXT("A jump counts from the start of the show, seconds"), Desk->AmbientSeconds(), 41.0, 1e-6);
	});

	It(TEXT("keeps what the part before left in the air where the Score changes at the moment that plays"), [this]() {
		const TSharedRef<FDesk> Desk = MakeShared<FDesk>();
		Desk->PlayScore(Firing(false));
		Desk->FollowWith(FFollowing{.Part = Firing(true)});
		Desk->SetTransport({.Seconds = 14.0, .bIsPlaying = true});
		Run(*Desk, 4.0);
		TestEqual(TEXT("It went over"), Desk->Turns(), 1U);
		const FConfettiState Before = Desk->Frame().Show.Effects.Devices.Confetti;
		Desk->PlayScore(Firing(true));
		const FConfettiState After = Desk->Frame().Show.Effects.Devices.Confetti;
		TestTrue(TEXT("Confetti falls"), Before.Shot.bHasFired && After.Shot.bHasFired);
		TestEqual(TEXT("As long ago as before, seconds"), After.Shot.SinceFiredSeconds, Before.Shot.SinceFiredSeconds, 1e-6);
	});
}

#endif

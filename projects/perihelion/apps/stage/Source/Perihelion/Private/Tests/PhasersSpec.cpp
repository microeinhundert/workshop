#include "Misc/AutomationTest.h"

#include "FixtureColor.h"
#include "RigLayout.h"
#include "Score.h"
#include "Stage/Desk.h"
#include "Stage/RigOrder.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * A transport at a moment.
	 */
	FPerihelionTransport At(const double Seconds, const bool bIsPlaying, const double Rate = 1.0)
	{
		FPerihelionTransport Transport;
		Transport.Seconds = Seconds;
		Transport.bIsPlaying = bIsPlaying;
		Transport.Rate = Rate;

		return Transport;
	}

	/**
	 * A step of a phaser of numbers.
	 */
	FPerihelionNumberStep Step(const double Value, const double Transition = 1.0, const double Width = 1.0)
	{
		FPerihelionNumberStep Step;
		Step.Value = Value;
		Step.Transition = Transition;
		Step.Width = Width;

		return Step;
	}

	/**
	 * A phaser through steps, a pass so many beats long.
	 */
	FPerihelionNumberPhaser Through(const TArray<FPerihelionNumberStep>& Steps, const double Beats, const TArray<double>& Phases = {})
	{
		FPerihelionNumberPhaser Phaser;
		Phaser.Steps = Steps;
		Phaser.Beats = Beats;
		Phaser.Phases = Phases;

		return Phaser;
	}

	/**
	 * An entry for a whole group.
	 */
	FPerihelionFixture Row(const EPerihelionFixtureGroup Group)
	{
		FPerihelionFixture Entry;
		Entry.Group = Group;

		return Entry;
	}

	/**
	 * Plays a desk on by a time, in frames of a sixtieth.
	 */
	void Play(Perihelion::FDesk& Desk, const double Seconds)
	{
		for (int32 Frame = 0; Frame < FMath::RoundToInt32(Seconds * 60.0); ++Frame)
		{
			Desk.Advance(1.0 / 60.0);
		}
	}

	/**
	 * The warning answered, so the flashes flash.
	 */
	void Warn(Perihelion::FDesk& Desk)
	{
		FPerihelionFlashes Warned;
		Warned.bIsWarningGiven = true;
		Desk.SetFlashes(Warned);
	}

	/**
	 * The first head of the rear truss.
	 */
	constexpr int32 FirstOfTruss = 55;
}

/**
 * What a phaser and a swing ask of the heads as the show runs, stands and jumps, and what the heads make of it.
 */
BEGIN_DEFINE_SPEC(FPhasersSpec, "Perihelion.Phasers", EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter)
END_DEFINE_SPEC(FPhasersSpec)

void FPhasersSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("a phaser"), [this]() {
		It(TEXT("walks a channel through its steps with the show's beat, each step going over from the one before"), [this]() {
			FDesk Desk;
			FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::RearTruss);
			Entry.Parameters.Pan.Phaser = Through({Step(0.0), Step(100.0, 0.5)}, 4.0);
			Desk.SetFixtures({{Entry}});

			// Each step lasts two beats: the first goes back to 0 over both, the second reaches 100 after one.
			const TPair<double, double> Expected[] = {{0.0, 100.0}, {1.0, 50.0}, {2.0, 0.0}, {2.5, 50.0}, {3.0, 100.0}, {3.75, 100.0}, {5.0, 50.0}};

			for (const TPair<double, double>& Beat : Expected)
			{
				FPerihelionShowParameters Held;
				Held.Clock.Beat = Beat.Key;
				Desk.SetShow(Held);
				TestEqual(FString::Printf(TEXT("Pan at beat %g"), Beat.Key), Desk.Targets().Fixtures[FirstOfTruss].Pan, Beat.Value, 1e-9);
			}
		});

		It(TEXT("gives a wide step more of the pass, and snaps without a transition"), [this]() {
			FDesk Desk;
			FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::RearTruss);
			Entry.Parameters.Dimmer.Phaser = Through({Step(1.0, 0.0, 1.0), Step(0.0, 0.0, 3.0)}, 4.0);
			Desk.SetFixtures({{Entry}});

			for (const TPair<double, double>& Beat : {TPair<double, double>{0.0, 1.0}, TPair<double, double>{0.99, 1.0}, TPair<double, double>{1.0, 0.0}, TPair<double, double>{3.99, 0.0}})
			{
				FPerihelionShowParameters Held;
				Held.Clock.Beat = Beat.Key;
				Desk.SetShow(Held);
				TestEqual(FString::Printf(TEXT("Dimmer at beat %g"), Beat.Key), Desk.Targets().Fixtures[FirstOfTruss].Dimmer, Beat.Value, 1e-9);
			}
		});

		It(TEXT("runs each place behind the clock by its phase, so a chase travels along the selection"), [this]() {
			FDesk Desk;
			FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::BackRow);
			Entry.Parameters.Dimmer.Phaser = Through({Step(1.0, 0.0), Step(0.0, 0.0, 28.0)}, 29.0, {0.0, 360.0});
			Desk.SetFixtures({{Entry}});

			for (const int32 Beat : {0, 1, 13, 28})
			{
				FPerihelionShowParameters Held;
				Held.Clock.Beat = Beat + 0.5;
				Desk.SetShow(Held);
				const FShowFrame Frame = Desk.Targets();
				TArray<int32> Lit;

				for (int32 Place = 0; Place < 29; ++Place)
				{
					if (Frame.Fixtures[195 + Place].Dimmer > 0.5)
					{
						Lit.Add(Place);
					}
				}

				TestEqual(FString::Printf(TEXT("The head lit at beat %d"), Beat), Lit, TArray<int32>{Beat});
			}
		});

		It(TEXT("lands every head where playing to the moment would have, after a jump of the transport"), [this]() {
			for (const double Moment : {4.0, 21.5, 58.25})
			{
				FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::Rails);
				Entry.Parameters.Tilt.Phaser = Through({Step(60.0), Step(100.0)}, 8.0, {0.0, 180.0});
				Entry.Parameters.Dimmer.Phaser = Through({Step(0.4), Step(0.9)}, 4.0, {0.0, 360.0});
				FDesk Played;
				Warn(Played);
				Played.SetFixtures({{Entry}});
				Played.SetTransport(At(Moment - 3.0, true));
				Play(Played, 3.0);
				Played.SetTransport(At(Played.Seconds(), false));
				FDesk Jumped;
				Warn(Jumped);
				Jumped.SetFixtures({{Entry}});
				Jumped.SetTransport(At(Played.Seconds(), false));
				const FShowFrame Left = Played.Frame();
				const FShowFrame Right = Jumped.Frame();

				for (int32 Head = 120; Head < 169; ++Head)
				{
					TestEqual(FString::Printf(TEXT("Tilt of head %d at %g s"), Head, Moment), Left.Fixtures[Head].Tilt, Right.Fixtures[Head].Tilt, 0.05);
					TestEqual(FString::Printf(TEXT("Dimmer of head %d at %g s"), Head, Moment), Left.Fixtures[Head].Dimmer, Right.Fixtures[Head].Dimmer, 0.005);
				}
			}
		});

		It(TEXT("holds with a paused show and runs as fast as the rate has it"), [this]() {
			/**
			 * The pan the desk asks for after a second of the world at a rate, 0 for a paused show.
			 */
			const auto PanAfter = [](const double Rate) {
				FDesk Desk;
				Warn(Desk);
				FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::RearTruss);
				Entry.Parameters.Pan.Phaser = Through({Step(0.0), Step(200.0)}, 256.0);
				Desk.SetFixtures({{Entry}});
				Desk.SetTransport(At(0.0, Rate > 0.0, FMath::Max(Rate, 1.0)));
				const double Before = Desk.Targets().Fixtures[FirstOfTruss].Pan;
				Play(Desk, 1.0);

				return Desk.Targets().Fixtures[FirstOfTruss].Pan - Before;
			};
			const double Once = PanAfter(1.0);

			TestEqual(TEXT("Paused"), PanAfter(0.0), 0.0, 1e-9);
			TestTrue(TEXT("Played"), FMath::Abs(Once) > 1.0);
			TestEqual(TEXT("Twice as fast"), PanAfter(2.0), 2.0 * Once, 0.02);
		});

		It(TEXT("follows a preset's new colour, and keeps the last one of a preset removed"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(16.25, false));
			FPerihelionColorPreset House;
			House.Name = TEXT("House");
			House.Color.Take(FLinearColor(1.0f, 0.25f, 0.5f));
			Desk.SetColorPresets({{House}});
			FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::RearTruss);
			Entry.Parameters.Color.Phaser.Steps.SetNum(2);

			for (FPerihelionColorStep& Colour : Entry.Parameters.Color.Phaser.Steps)
			{
				Colour.Value = FPerihelionColor::Following(TEXT("House"));
			}

			Desk.SetFixtures({{Entry}});
			House.Color.Take(FLinearColor(0.25f, 1.0f, 0.5f));
			Desk.SetColorPresets({{House}});
			const FixtureColor::FFilters Flags = FixtureColor::FiltersFor(FLinearColor(0.25f, 1.0f, 0.5f), Personalities::Profile);

			TestEqual(TEXT("The new colour"), Desk.Targets().Fixtures[FirstOfTruss].Cyan, Flags.Cyan);

			Desk.RemoveColorPresets({{TEXT("House")}});

			TestEqual(TEXT("The colour it had last"), Desk.Targets().Fixtures[FirstOfTruss].Cyan, Flags.Cyan);
		});

		It(TEXT("snaps a wheel from gobo to gobo"), [this]() {
			FDesk Desk;
			FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::RearTruss);
			Entry.Parameters.RotatingGobo.Phaser.Steps.SetNum(2);
			Entry.Parameters.RotatingGobo.Phaser.Steps[0].Value = 2;
			Entry.Parameters.RotatingGobo.Phaser.Steps[1].Value = 5;
			Entry.Parameters.RotatingGobo.Phaser.Beats = 2.0;
			Desk.SetFixtures({{Entry}});

			for (const TPair<double, int32>& Beat : {TPair<double, int32>{0.0, 2}, TPair<double, int32>{0.9, 2}, TPair<double, int32>{1.0, 5}, TPair<double, int32>{2.0, 2}})
			{
				FPerihelionShowParameters Held;
				Held.Clock.Beat = Beat.Key;
				Desk.SetShow(Held);
				TestEqual(FString::Printf(TEXT("Gobo at beat %g"), Beat.Key), Desk.Targets().Fixtures[FirstOfTruss].RotatingGobo, Beat.Value);
			}
		});

		It(TEXT("gives way to a value set after it, and is cleared by a release"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(16.25, false));
			FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::RearTruss);
			Entry.Parameters.Pan.Phaser = Through({Step(-90.0), Step(90.0)}, 4.0);
			Desk.SetFixtures({{Entry}});
			FPerihelionFixture Still = Row(EPerihelionFixtureGroup::RearTruss);
			Still.Parameters.Pan = FPerihelionNumbers::Hard(12.0);
			Desk.SetFixtures({{Still}});

			TestEqual(TEXT("The value"), Desk.Targets().Fixtures[FirstOfTruss].Pan, 12.0);

			Desk.SetFixtures({{Entry}});
			Desk.Release({});

			TestEqual(TEXT("Playback's"), Desk.Targets().Fixtures[FirstOfTruss].Pan, Score::FrameAt(16.25).Fixtures[FirstOfTruss].Pan);
		});

		It(TEXT("runs along a bank of lasers as along heads, its colour, its count of beams and its level each at a pace of its own"), [this]() {
			FPerihelionColorStep Red;
			Red.Value = FPerihelionColor::Hard(FLinearColor::Red);
			FPerihelionColorStep Blue;
			Blue.Value = FPerihelionColor::Hard(FLinearColor::Blue);
			FPerihelionLaser Entry;
			Entry.Bank = EPerihelionLaserBank::Gaps;
			Entry.Parameters.Level.Phaser = Through({Step(1.0, 0.0), Step(0.0, 0.0, 19.0)}, 20.0, {0.0, 360.0});
			Entry.Parameters.Color.Phaser.Steps = {Red, Blue};
			Entry.Parameters.Color.Phaser.Beats = 4.0;
			Entry.Parameters.Beams.Phaser.Steps.SetNum(2);
			Entry.Parameters.Beams.Phaser.Steps[0].Value = 2;
			Entry.Parameters.Beams.Phaser.Steps[1].Value = 9;
			Entry.Parameters.Beams.Phaser.Beats = 8.0;
			FDesk Desk;
			Desk.SetLasers({{Entry}});
			const TConstArrayView<FRigPlace> Bank = RigOrder::ProjectorsOf(ELaserBank::Gaps);

			for (const int32 Beat : {0, 5, 19})
			{
				FPerihelionShowParameters Held;
				Held.Clock.Beat = Beat + 0.5;
				Desk.SetShow(Held);
				const FShowFrame Frame = Desk.Targets();

				for (int32 Place = 0; Place < Bank.Num(); ++Place)
				{
					const FLaserState& Laser = Frame.Lasers[Bank[Place].Id];
					TestEqual(FString::Printf(TEXT("Level of place %d at beat %d"), Place, Beat), Laser.Level, Place == Beat ? 1.0 : 0.0);
					TestEqual(FString::Printf(TEXT("Beams of place %d at beat %d"), Place, Beat), Laser.Beams, Beat % 8 < 4 ? 2 : 9);
				}

				// Half a beat into a step of two: a quarter of the way over to it.
				const bool bIsToRed = Beat % 4 < 2;
				const float Gone = 0.25f + 0.5f * static_cast<float>(Beat % 2);
				const FLinearColor Expected = FMath::Lerp(bIsToRed ? FLinearColor::Blue : FLinearColor::Red, bIsToRed ? FLinearColor::Red : FLinearColor::Blue, Gone);
				TestTrue(FString::Printf(TEXT("Colour at beat %d"), Beat), Frame.Lasers[Bank[0].Id].Color.Equals(Expected, 1e-5f));
			}
		});
	});

	Describe(TEXT("a swing"), [this]() {
		It(TEXT("adds its steps to the values it comes with, to what is held, and to playback's"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(16.25, false));
			FPerihelionShowParameters Held;
			Held.Clock.Beat = 0.0;
			Desk.SetShow(Held);
			const double Playback = Desk.Targets().Fixtures[FirstOfTruss].Tilt;
			FPerihelionFixture Swinging = Row(EPerihelionFixtureGroup::RearTruss);
			Swinging.Parameters.Tilt.Swing = Through({Step(-5.0, 0.0), Step(5.0, 0.0)}, 2.0);
			Desk.SetFixtures({{Swinging}});

			TestEqual(TEXT("On playback"), Desk.Targets().Fixtures[FirstOfTruss].Tilt, Playback - 5.0, 1e-9);

			FPerihelionFixture Fanned = Swinging;
			Fanned.Parameters.Tilt.Values = {40.0, 80.0};
			Desk.SetFixtures({{Fanned}});

			TestEqual(TEXT("On the first of a fan"), Desk.Targets().Fixtures[FirstOfTruss].Tilt, 35.0, 1e-9);
			TestEqual(TEXT("On the last of it"), Desk.Targets().Fixtures[FirstOfTruss + 64].Tilt, 75.0, 1e-9);

			FPerihelionFixture Still = Row(EPerihelionFixtureGroup::RearTruss);
			Still.Parameters.Tilt = FPerihelionNumbers::Hard(50.0);
			Desk.SetFixtures({{Still}});

			TestEqual(TEXT("Ended by a value"), Desk.Targets().Fixtures[FirstOfTruss].Tilt, 50.0, 1e-9);

			Desk.SetFixtures({{Swinging}});

			TestEqual(TEXT("On the value held"), Desk.Targets().Fixtures[FirstOfTruss].Tilt, 45.0, 1e-9);
		});

		It(TEXT("keeps the channel within its range"), [this]() {
			FDesk Desk;
			FPerihelionShowParameters Held;
			Held.Clock.Beat = 0.0;
			Desk.SetShow(Held);
			FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::RearTruss);
			Entry.Parameters.Dimmer = FPerihelionNumbers::Hard(0.9);
			Entry.Parameters.Dimmer.Swing = Through({Step(0.5, 0.0), Step(-1.0, 0.0)}, 2.0);
			Desk.SetFixtures({{Entry}});

			TestEqual(TEXT("At its top"), Desk.Targets().Fixtures[FirstOfTruss].Dimmer, 1.0);

			Held.Clock.Beat = 1.0;
			Desk.SetShow(Held);

			TestEqual(TEXT("At its bottom"), Desk.Targets().Fixtures[FirstOfTruss].Dimmer, 0.0);
		});

		It(TEXT("turns the other way on a mirrored wing where the selection has it, as the pan does"), [this]() {
			FDesk Desk;
			FPerihelionShowParameters Held;
			Held.Clock.Beat = 0.0;
			Desk.SetShow(Held);
			FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::RearTruss);
			Entry.Selection.Wings = 2;
			Entry.Selection.bIsPanMirrored = true;
			Entry.Selection.bIsTiltMirrored = true;
			Entry.Parameters.Pan.Values = {30.0, 0.0};
			Entry.Parameters.Tilt = FPerihelionNumbers::Hard(60.0);
			Entry.Parameters.Tilt.Swing = Through({Step(10.0, 0.0), Step(-10.0, 0.0)}, 2.0);
			Desk.SetFixtures({{Entry}});
			const FShowFrame Frame = Desk.Targets();

			TestEqual(TEXT("Pan on the left"), Frame.Fixtures[FirstOfTruss].Pan, 30.0, 1e-9);
			TestEqual(TEXT("Pan on the right"), Frame.Fixtures[FirstOfTruss + 64].Pan, -30.0, 1e-9);
			TestEqual(TEXT("Tilt on the left"), Frame.Fixtures[FirstOfTruss].Tilt, 70.0, 1e-9);
			TestEqual(TEXT("Tilt on the right"), Frame.Fixtures[FirstOfTruss + 64].Tilt, 50.0, 1e-9);
		});
	});

	Describe(TEXT("the heads under a phaser"), [this]() {
		It(TEXT("follow a pan faster than they turn as far as their motors allow"), [this]() {
			FDesk Desk;
			Warn(Desk);
			FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::RearTruss);
			Entry.Parameters.MoveSpeed = FPerihelionNumbers::Hard(1.0);
			Entry.Parameters.Pan.Phaser = Through({Step(-200.0, 0.0), Step(200.0, 0.0)}, 1.0);
			Desk.SetFixtures({{Entry}});
			Desk.SetTransport(At(10.0, true));
			double Furthest = 0.0;
			double Fastest = 0.0;
			double Before = Desk.Frame().Fixtures[FirstOfTruss].Pan;

			for (int32 Frame = 0; Frame < 240; ++Frame)
			{
				Desk.Advance(1.0 / 60.0);
				const double Pan = Desk.Frame().Fixtures[FirstOfTruss].Pan;
				Furthest = FMath::Max(Furthest, FMath::Abs(Pan));
				Fastest = FMath::Max(Fastest, FMath::Abs(Pan - Before) * 60.0);
				Before = Pan;
			}

			TestTrue(TEXT("Never as far as asked"), Furthest < 200.0);
			TestTrue(TEXT("Moved"), Furthest > 5.0);
			TestTrue(TEXT("No faster than the head turns"), Fastest <= Personalities::Profile.Speeds.Pan.Speed * 1.01);
		});

		It(TEXT("tilt no faster and speed up no harder than their motors do, and come up to both"), [this]() {
			// The speed and the acceleration are read off the tilt of three steps of the mechanics in a row.
			constexpr double Between = FDesk::MechanicsStepSeconds;
			const Mechanics::FLimits& Tilt = Personalities::Profile.Speeds.Tilt;
			FDesk Desk;
			Warn(Desk);
			FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::RearTruss);
			Entry.Parameters.MoveSpeed = FPerihelionNumbers::Hard(1.0);
			// The whole travel, far enough that a motor without its bound on speed would pass it.
			Entry.Parameters.Tilt.Phaser = Through({Step(0.0, 0.0), Step(180.0, 0.0)}, 12.0);
			Desk.SetFixtures({{Entry}});
			Desk.SetTransport(At(10.0, true));
			double Fastest = 0.0;
			double Hardest = 0.0;
			double Before = Desk.Frame().Fixtures[FirstOfTruss].Tilt;
			double SpeedBefore = 0.0;

			for (int32 Moved = 0; Moved < FMath::RoundToInt32(6.0 * FDesk::MechanicsStepsASecond); ++Moved)
			{
				Desk.Advance(Between);
				const double Now = Desk.Frame().Fixtures[FirstOfTruss].Tilt;
				const double Speed = (Now - Before) / Between;
				Fastest = FMath::Max(Fastest, FMath::Abs(Speed));
				Hardest = Moved > 0 ? FMath::Max(Hardest, FMath::Abs(Speed - SpeedBefore) / Between) : 0.0;
				Before = Now;
				SpeedBefore = Speed;
			}

			TestTrue(FString::Printf(TEXT("%.1f degrees a second at most"), Fastest), Fastest <= Tilt.Speed * 1.001 && Fastest > Tilt.Speed * 0.8);
			TestTrue(FString::Printf(TEXT("%.1f degrees a second squared at most"), Hardest), Hardest <= Tilt.Acceleration * 1.001 && Hardest > Tilt.Acceleration * 0.8);
		});

		It(TEXT("move their colour flags at the flags' own speed"), [this]() {
			FDesk Desk;
			Warn(Desk);
			FPerihelionFixture Entry = Row(EPerihelionFixtureGroup::RearTruss);
			Entry.Parameters.Color.Phaser.Beats = 1.0;
			Entry.Parameters.Color.Phaser.Steps.SetNum(2);
			Entry.Parameters.Color.Phaser.Steps[0].Value = FPerihelionColor::Hard(FLinearColor::Red);
			Entry.Parameters.Color.Phaser.Steps[0].Transition = 0.0;
			Entry.Parameters.Color.Phaser.Steps[1].Value = FPerihelionColor::Hard(FLinearColor::Blue);
			Entry.Parameters.Color.Phaser.Steps[1].Transition = 0.0;
			Desk.SetFixtures({{Entry}});
			Desk.SetTransport(At(10.0, true));
			const double FlagSpeed = Personalities::Profile.Speeds.Flags.Speed;
			bool bWasBetween = false;
			double Fastest = 0.0;
			FFixtureState Before = Desk.Frame().Fixtures[FirstOfTruss];

			for (int32 Frame = 0; Frame < 120; ++Frame)
			{
				Desk.Advance(1.0 / 60.0);
				const double Asked = Desk.Targets().Fixtures[FirstOfTruss].Cyan;
				const FFixtureState Now = Desk.Frame().Fixtures[FirstOfTruss];
				bWasBetween |= FMath::Abs(Now.Cyan - Asked) > 0.05;

				for (double FFixtureState::* const Flag : {&FFixtureState::Cyan, &FFixtureState::Magenta, &FFixtureState::Yellow})
				{
					Fastest = FMath::Max(Fastest, FMath::Abs(Now.*Flag - Before.*Flag) * 60.0);
				}

				Before = Now;
			}

			TestTrue(TEXT("On its way between the colours"), bWasBetween);
			TestTrue(FString::Printf(TEXT("%.2f of a flag's travel a second at most"), Fastest), Fastest <= FlagSpeed * 1.01 && Fastest > FlagSpeed * 0.5);
		});

		It(TEXT("cannot flash the room faster than its limit, which the answer says"), [this]() {
			/**
			 * Whether the desk says it holds back flashes of a dimmer that snaps on and off over so many beats, and how
			 * many it held back in four seconds.
			 */
			const auto Strike = [](const double Beats) {
				FDesk Desk;
				Warn(Desk);
				Desk.SetTransport(At(1.0, true));
				TArray<FPerihelionFixture> Entries;

				for (int32 Group = 0; Group < FixtureGroupCount; ++Group)
				{
					FPerihelionFixture Entry = Row(static_cast<EPerihelionFixtureGroup>(Group));
					Entry.Parameters.Shutter = FPerihelionNumbers::Hard(1.0);
					Entry.Parameters.ShutterMode = EPerihelionShutterMode::Steady;
					Entry.Parameters.Dimmer.Phaser = Through({Step(1.0, 0.0), Step(0.0, 0.0)}, Beats);
					Entries.Add(Entry);
				}

				const bool bIsLimited = Desk.SetFixtures({Entries}) == EPerihelionFlashForecast::SomeHeldBack;
				const int32 Before = Desk.State().FlashesHeldBack;
				Play(Desk, 4.0);

				return TPair<bool, int32>(bIsLimited, Desk.State().FlashesHeldBack - Before);
			};
			const TPair<bool, int32> Fast = Strike(0.25);

			TestTrue(TEXT("A fast one is said to be held back"), Fast.Key);
			TestTrue(TEXT("And is"), Fast.Value > 0);
			TestFalse(TEXT("A slow one passes"), Strike(16.0).Key);
		});
	});
}

#endif

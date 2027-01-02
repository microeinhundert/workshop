#include "Misc/AutomationTest.h"

#include "FixturePersonality.h"
#include "Fixtures/RigMechanics.h"
#include "Mechanics.h"
#include "RigLayout.h"
#include "Score.h"
#include "Score/ScoreSteps.h"
#include "SmoothedMotion.h"
#include "Stage/Desk.h"
#include "Stage/ShowSteps.h"
#include "Tests/Yardstick.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * A transport at a moment, playing at the score's rate or held.
	 */
	FPerihelionTransport TransportAt(const double Seconds, const bool bIsPlaying)
	{
		FPerihelionTransport Transport;
		Transport.Seconds = Seconds;
		Transport.bIsPlaying = bIsPlaying;

		return Transport;
	}

	/**
	 * A command that programs one head, by its id.
	 */
	FPerihelionFixtures Programming(const int32 Id, const FPerihelionFixtureParameters& Parameters)
	{
		FPerihelionFixture Fixture;
		Fixture.Id = Id;
		Fixture.Parameters = Parameters;

		FPerihelionFixtures Fixtures;
		Fixtures.Fixtures.Add(Fixture);

		return Fixtures;
	}

	/**
	 * Advances a desk by a span of seconds in frames of a given length,
	 * the last one shorter where the span is not a whole number of them.
	 */
	void Play(Perihelion::FDesk& Desk, const double Seconds, const double Frame)
	{
		double Elapsed = 0.0;

		while (Elapsed + Frame < Seconds)
		{
			Desk.Advance(Frame);
			Elapsed += Frame;
		}

		Desk.Advance(Seconds - Elapsed);
	}

	/**
	 * An apron head, which stands on the deck, so no carrier moves it.
	 */
	constexpr int32 ApronHead = 3;

	/**
	 * Whether a value lies in a range, its lower end included and its upper end not.
	 */
	bool IsWithin(const double Value, const double From, const double To)
	{
		return Value >= From && Value < To;
	}

	/**
	 * How far the heads of two frames differ at most, over their aims, dimmers, zooms and flags.
	 */
	double FurthestApart(const Perihelion::FShowFrame& First, const Perihelion::FShowFrame& Second)
	{
		double Furthest = 0.0;

		for (int32 Id = 0; Id < Perihelion::FixtureCount; ++Id)
		{
			const Perihelion::FFixtureState& A = First.Fixtures[Id];
			const Perihelion::FFixtureState& B = Second.Fixtures[Id];

			for (const double Apart : {A.Pan - B.Pan, A.Tilt - B.Tilt, A.Dimmer - B.Dimmer, A.Zoom - B.Zoom, A.Cyan - B.Cyan, A.Magenta - B.Magenta})
			{
				Furthest = FMath::Max(Furthest, FMath::Abs(Apart));
			}
		}

		return Furthest;
	}

	/**
	 * The most any head pans (x) and tilts (y) over frames in a row, told from each head's last four aims.
	 */
	struct FMovesSeen
	{
		/**
		 * The most speed, degrees a second.
		 */
		FVector2D Fastest = FVector2D::ZeroVector;

		/**
		 * The most acceleration, degrees a second squared.
		 */
		FVector2D Hardest = FVector2D::ZeroVector;

		/**
		 * The most change of the acceleration, degrees a second cubed.
		 */
		FVector2D Sharpest = FVector2D::ZeroVector;

		/**
		 * Takes the next frame, as long after the last as every other; from the fourth on they count.
		 */
		void See(const Perihelion::FShowFrame& Shown, const double FrameSeconds)
		{
			++Frames;

			for (int32 Id = 0; Id < Perihelion::FixtureCount; ++Id)
			{
				TStaticArray<FVector2D, 4>& Aim = Aims[Id];
				Aim[0] = Aim[1];
				Aim[1] = Aim[2];
				Aim[2] = Aim[3];
				Aim[3] = FVector2D(Shown.Fixtures[Id].Pan, Shown.Fixtures[Id].Tilt);

				if (Frames >= 4)
				{
					Fastest = FVector2D::Max(Fastest, (Aim[3] - Aim[2]).GetAbs() / FrameSeconds);
					Hardest = FVector2D::Max(Hardest, (Aim[3] - 2.0 * Aim[2] + Aim[1]).GetAbs() / FMath::Square(FrameSeconds));
					Sharpest = FVector2D::Max(Sharpest, (Aim[3] - 3.0 * Aim[2] + 3.0 * Aim[1] - Aim[0]).GetAbs() / FMath::Cube(FrameSeconds));
				}
			}
		}

		/**
		 * The frames seen.
		 */
		int32 Frames = 0;

		/**
		 * Each head's last four aims, the latest last.
		 */
		TStaticArray<TStaticArray<FVector2D, 4>, Perihelion::FixtureCount> Aims = TStaticArray<TStaticArray<FVector2D, 4>, Perihelion::FixtureCount>(InPlace, TStaticArray<FVector2D, 4>(InPlace, FVector2D::ZeroVector));
	};
}

/**
 * The moving heads as their mechanics have them, watched through the desk: how they follow the score and a command, how
 * a jump and a capture's hold land them, and what they cost the game thread.
 */
BEGIN_DEFINE_SPEC(FHeadMechanicsSpec, "Perihelion.HeadMechanics", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FHeadMechanicsSpec)

void FHeadMechanicsSpec::Define()
{
	using namespace Perihelion;

	const FFixtureSpeeds& Speeds = Personalities::Profile.Speeds;

	Describe(TEXT("Playing the score"), [this, Speeds]() {
		It(TEXT("shows every head alike at a moment, whether the stage played up to it at 24, 60 or 144 frames a second"), [this]() {
			/**
			 * What the stage shows after playing the same span at a frame rate.
			 */
			const auto PlayedAt = [](const double FramesPerSecond) {
				FDesk Desk;
				Desk.SetTransport(TransportAt(20.0, true));
				Play(Desk, 7.3, 1.0 / FramesPerSecond);
				return Desk.Frame();
			};
			const FShowFrame Cinema = PlayedAt(24.0);

			for (const double FramesPerSecond : {60.0, 144.0})
			{
				const double Furthest = FurthestApart(Cinema, PlayedAt(FramesPerSecond));
				TestTrue(FString::Printf(TEXT("The largest difference at 24 and %.0f frames a second, %g, is a rounding's"), FramesPerSecond, Furthest), Furthest < 1e-6);
			}
		});

		It(TEXT("never moves a head past its top speed, past its acceleration or with a jerk, whatever the score asks"), [this, Speeds]() {
			// The whole score at 220 frames a second: the speed, the acceleration
			// and its change from the pan and the tilt of four frames in a row.
			constexpr double Frame = 1.0 / 220.0;
			constexpr double Window = Mechanics::FSmoothedMotion::WindowSeconds;
			FDesk Desk;
			Desk.SetTransport(TransportAt(0.0, true));
			FMovesSeen Seen;

			for (int32 Index = 0; Index < 90 * 220; ++Index)
			{
				Desk.Advance(Frame);
				Seen.See(Desk.Frame(), Frame);
			}

			TestTrue(FString::Printf(TEXT("Pan %.2f degrees a second"), Seen.Fastest.X), Seen.Fastest.X <= Speeds.Pan.Speed * 1.0001);
			TestTrue(FString::Printf(TEXT("Tilt %.2f degrees a second"), Seen.Fastest.Y), Seen.Fastest.Y <= Speeds.Tilt.Speed * 1.0001);
			TestTrue(FString::Printf(TEXT("Pan %.2f degrees a second squared"), Seen.Hardest.X), Seen.Hardest.X <= Speeds.Pan.Acceleration * 1.0001);
			TestTrue(FString::Printf(TEXT("Tilt %.2f degrees a second squared"), Seen.Hardest.Y), Seen.Hardest.Y <= Speeds.Tilt.Acceleration * 1.0001);
			TestTrue(FString::Printf(TEXT("Pan %.0f degrees a second cubed"), Seen.Sharpest.X), Seen.Sharpest.X <= 2.0 * Speeds.Pan.Acceleration / Window * 1.001);
			TestTrue(FString::Printf(TEXT("Tilt %.0f degrees a second cubed"), Seen.Sharpest.Y), Seen.Sharpest.Y <= 2.0 * Speeds.Tilt.Acceleration / Window * 1.001);
		});

		It(TEXT("lands a jump with the heads where playing up to the moment has them, within what the pre-roll bounds"), [this]() {
			// Two of the moments stand just after an act's change, at 30
			// and 75 s, with the heads still under way to its first aims.
			for (const double Moment : {12.0, 31.25, 49.7, 77.0})
			{
				FDesk Played;
				FDesk Jumped;
				// From a moment on none of the desk's own steps.
				Played.SetTransport(TransportAt(Moment - 9.01, true));
				Play(Played, 9.01, 1.0 / 60.0);
				Jumped.SetTransport(TransportAt(Moment, true));

				const FShowFrame PlayedFrame = Played.Frame();
				const FShowFrame JumpedFrame = Jumped.Frame();
				double Aim = 0.0;
				double Level = 0.0;

				for (int32 Id = 0; Id < FixtureCount; ++Id)
				{
					Aim = FMath::Max(Aim, FMath::Abs(PlayedFrame.Fixtures[Id].Pan - JumpedFrame.Fixtures[Id].Pan));
					Aim = FMath::Max(Aim, FMath::Abs(PlayedFrame.Fixtures[Id].Tilt - JumpedFrame.Fixtures[Id].Tilt));
					Level = FMath::Max(Level, FMath::Abs(PlayedFrame.Fixtures[Id].Dimmer - JumpedFrame.Fixtures[Id].Dimmer));
				}

				TestTrue(FString::Printf(TEXT("At %.2f s the aims differ by %.4f°"), Moment, Aim), Aim < 0.01);
				TestTrue(FString::Printf(TEXT("At %.2f s the dimmers differ by %.4f"), Moment, Level), Level < 0.01);
			}
		});

		It(TEXT("keeps every head within its travel: pan within ±270°, tilt within 135° of the base's axis, zoom within 5° to 55°"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(0.0, true));

			for (int32 Step = 0; Step < 90 * 10; ++Step)
			{
				Desk.Advance(0.1);
				const FShowFrame Frame = Desk.Frame();

				for (int32 Id = 0; Id < FixtureCount; ++Id)
				{
					const FFixtureState& Head = Frame.Fixtures[Id];

					if (FMath::Abs(Head.Pan) > 270.0 + 1e-9 || Head.Tilt < -1e-9 || Head.Tilt > 135.0 + 1e-9 || Head.Zoom < 5.0 - 1e-9 || Head.Zoom > 55.0 + 1e-9)
					{
						AddError(FString::Printf(TEXT("Head %d at %.1f s: pan %.2f, tilt %.2f, zoom %.2f"), Id, Desk.Seconds(), Head.Pan, Head.Tilt, Head.Zoom));
						return;
					}
				}
			}
		});
	});

	Describe(TEXT("A programmed head"), [this, Speeds]() {
		It(TEXT("turns half round in the time its class was measured at, two and a half seconds"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			FPerihelionFixtureParameters Rest;
			Rest.Pan = FPerihelionNumbers::Hard(-120.0);
			Rest.Tilt = FPerihelionNumbers::Hard(60.0);
			Desk.SetFixtures(Programming(ApronHead, Rest));
			Play(Desk, 5.0, 1.0 / 60.0);

			TestEqual(TEXT("Settled pan"), Desk.Frame().Fixtures[ApronHead].Pan, -120.0, 1e-6);

			// 60° is reached only one way: its other turns, -300° and 420°, lie past the head's 270°.
			FPerihelionFixtureParameters Swing;
			Swing.Pan = FPerihelionNumbers::Hard(60.0);
			Desk.SetFixtures(Programming(ApronHead, Swing));
			Play(Desk, 1.25, 1.0 / 60.0);
			TestTrue(FString::Printf(TEXT("Halfway at half its time, at %.1f degrees"), Desk.Frame().Fixtures[ApronHead].Pan), FMath::Abs(Desk.Frame().Fixtures[ApronHead].Pan + 30.0) < 5.0);

			// It takes a target with the desk's next frame, up to a 44th of a second after the command.
			Play(Desk, 1.1, 1.0 / 60.0);
			TestTrue(TEXT("Still on its way after 2.35 s"), Desk.Frame().Fixtures[ApronHead].Pan < 60.0 - 0.5);

			Play(Desk, 0.2, 1.0 / 60.0);
			TestEqual(TEXT("There after 2.55 s"), Desk.Frame().Fixtures[ApronHead].Pan, 60.0, 1e-3);
		});

		It(TEXT("carries its speed and its acceleration on through a command that sends it elsewhere"), [this, Speeds]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			FPerihelionFixtureParameters Away;
			Away.Pan = FPerihelionNumbers::Hard(-120.0);
			Desk.SetFixtures(Programming(ApronHead, Away));
			Play(Desk, 6.0, 1.0 / 60.0);

			// Half round, which has one way within its travel, then, at speed and off the desk's own beat, back.
			constexpr double Frame = 1.0 / 220.0;
			TArray<double> Pans;

			/**
			 * Runs the desk for some frames and keeps the head's pan of each.
			 */
			const auto Watch = [&Desk, &Pans](const int32 Frames) {
				for (int32 Index = 0; Index < Frames; ++Index)
				{
					Desk.Advance(Frame);
					Pans.Add(Desk.Frame().Fixtures[ApronHead].Pan);
				}
			};
			FPerihelionFixtureParameters Across;
			Across.Pan = FPerihelionNumbers::Hard(60.0);
			Desk.SetFixtures(Programming(ApronHead, Across));
			Watch(263);
			Desk.SetFixtures(Programming(ApronHead, Away));
			Watch(400);

			double Sharpest = 0.0;

			for (int32 Index = 3; Index < Pans.Num(); ++Index)
			{
				Sharpest = FMath::Max(Sharpest, FMath::Abs(Pans[Index] - 3.0 * Pans[Index - 1] + 3.0 * Pans[Index - 2] - Pans[Index - 3]) / FMath::Cube(Frame));
			}

			const double Eased = 2.0 * Speeds.Pan.Acceleration / Mechanics::FSmoothedMotion::WindowSeconds;
			TestTrue(FString::Printf(TEXT("Its acceleration changes by %.0f degrees a second cubed at most, eased to %.0f"), Sharpest, Eased), Sharpest <= Eased * 1.001);
			TestTrue(TEXT("It was moving fast"), Pans[262] - Pans[261] > 100.0 * Frame);
		});

		It(TEXT("pans at a fraction of its top speed at a lower move speed"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			FPerihelionFixtureParameters Rest;
			Rest.Pan = FPerihelionNumbers::Hard(0.0);
			Desk.SetFixtures(Programming(ApronHead, Rest));
			Play(Desk, 5.0, 1.0 / 60.0);

			// 150° is nearer than its other turn, -210°.
			FPerihelionFixtureParameters Swing;
			Swing.Pan = FPerihelionNumbers::Hard(150.0);
			Swing.MoveSpeed = FPerihelionNumbers::Hard(0.1);
			Desk.SetFixtures(Programming(ApronHead, Swing));
			Play(Desk, 1.0, 1.0 / 60.0);
			const double Before = Desk.Frame().Fixtures[ApronHead].Pan;
			Play(Desk, 1.0, 1.0 / 60.0);

			TestEqual(TEXT("Degrees panned in a second at a tenth of 185 a second"), Desk.Frame().Fixtures[ApronHead].Pan - Before, 18.5, 1e-3);
		});

		It(TEXT("goes to the pan it is asked for, not to the same aim a turn away, wherever it was"), [this]() {
			// -170° and 190° point it alike: from either side and from home.
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));

			for (const double Asked : {170.0, 190.0, 170.0, -170.0, 190.0, 0.0, 190.0, -170.0})
			{
				FPerihelionFixtureParameters Parameters;
				Parameters.Pan = FPerihelionNumbers::Hard(Asked);
				Desk.SetFixtures(Programming(ApronHead, Parameters));
				Play(Desk, 5.0, 1.0 / 60.0);

				TestEqual(*FString::Printf(TEXT("Asked for %.0f°"), Asked), Desk.Frame().Fixtures[ApronHead].Pan, Asked, 1e-6);
			}
		});

		It(TEXT("stops its tilt at 135° from the base's axis"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			FPerihelionFixtureParameters Over;
			Over.Tilt = FPerihelionNumbers::Hard(170.0);
			Desk.SetFixtures(Programming(ApronHead, Over));
			Play(Desk, 5.0, 1.0 / 60.0);

			TestEqual(TEXT("Tilt"), Desk.Frame().Fixtures[ApronHead].Tilt, 135.0, 1e-6);
		});

		It(TEXT("turns its colour wheel through the slots between, and snaps its shutter with the desk's next step"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			FPerihelionFixtureParameters Open;
			Open.ColorWheel = FPerihelionNumbers::Hard(0.0);
			Open.Dimmer = FPerihelionNumbers::Hard(1.0);
			Desk.SetFixtures(Programming(ApronHead, Open));
			Play(Desk, 5.0, 1.0 / 60.0);

			FPerihelionFixtureParameters Fifth;
			Fifth.ColorWheel = FPerihelionNumbers::Hard(5.0);
			Fifth.Shutter = FPerihelionNumbers::Hard(0.0);
			Desk.SetFixtures(Programming(ApronHead, Fifth));
			Desk.Advance(FDesk::MechanicsStepSeconds);

			TestEqual(TEXT("Shutter closed with the desk's next step"), Desk.Frame().Fixtures[ApronHead].Shutter, 0.0);

			bool bPassedThird = false;

			for (int32 Step = 0; Step < 60; ++Step)
			{
				Desk.Advance(1.0 / 120.0);
				const double Wheel = Desk.Frame().Fixtures[ApronHead].ColorWheel;
				bPassedThird |= IsWithin(Wheel, 2.5, 3.5);
			}

			TestTrue(TEXT("The wheel passed slot 3"), bPassedThird);
			TestEqual(TEXT("The wheel is on slot 5"), Desk.Frame().Fixtures[ApronHead].ColorWheel, 5.0, 1e-6);
		});

		It(TEXT("reports where its animation wheel has turned, at the speed it spins"), [this, Speeds]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			const double Speed = Speeds.AnimationRotation.Speed / 2.0;
			FPerihelionFixtureParameters Spinning;
			Spinning.AnimationWheel = FPerihelionNumbers::Hard(1.0);
			Spinning.AnimationWheelSpeed = FPerihelionNumbers::Hard(Speed);
			Desk.SetFixtures(Programming(ApronHead, Spinning));
			Play(Desk, 5.0, 1.0 / 60.0);

			constexpr double Seconds = 0.35;
			const double Before = Desk.Frame().Fixtures[ApronHead].AnimationWheelAngle;
			Play(Desk, Seconds, 1.0 / 60.0);
			const double After = Desk.Frame().Fixtures[ApronHead].AnimationWheelAngle;

			TestTrue(FString::Printf(TEXT("The angle %.3f° within a turn"), After), IsWithin(After, 0.0, 360.0));
			TestEqual(TEXT("It turned its speed times the time"), FMath::Fmod(After - Before + 360.0, 360.0), FMath::Fmod(Speed * Seconds, 360.0), 1e-6);
		});

		It(TEXT("reports its prism's arm swinging in, and names the prism once the arm is half in"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			FPerihelionFixtureParameters Out;
			Out.Prism = EPerihelionPrism::None;
			Desk.SetFixtures(Programming(ApronHead, Out));
			Play(Desk, 5.0, 1.0 / 60.0);

			TestEqual(TEXT("The arm out"), Desk.Frame().Fixtures[ApronHead].PrismInsertion, 0.0);

			FPerihelionFixtureParameters In;
			In.Prism = EPerihelionPrism::Circular;
			Desk.SetFixtures(Programming(ApronHead, In));
			bool bSawSwingingUnnamed = false;
			bool bSawSwingingNamed = false;

			for (int32 Frame = 0; Frame < 120; ++Frame)
			{
				Desk.Advance(1.0 / 120.0);
				const FFixtureState& Head = Desk.Frame().Fixtures[ApronHead];
				bSawSwingingUnnamed |= Head.PrismInsertion > 0.0 && Head.PrismInsertion < 0.5 && Head.Prism == EPrism::None;
				bSawSwingingNamed |= Head.PrismInsertion >= 0.5 && Head.PrismInsertion < 1.0 && Head.Prism == EPrism::Circular;
			}

			TestTrue(TEXT("The arm on its way in before it is half in, the prism not yet named"), bSawSwingingUnnamed);
			TestTrue(TEXT("The arm on its way in past half, the prism named"), bSawSwingingNamed);
			TestEqual(TEXT("The arm in"), Desk.Frame().Fixtures[ApronHead].PrismInsertion, 1.0);
		});

		It(TEXT("keeps its strobe's clock running while the transport holds, runs it with the show while it plays, and sets it at a jump"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(10.0, false));
			FPerihelionFixtureParameters Strobing;
			Strobing.ShutterMode = EPerihelionShutterMode::Strobe;
			Strobing.StrobeRate = FPerihelionNumbers::Hard(10.0);
			Desk.SetFixtures(Programming(ApronHead, Strobing));

			const uint64 Before = Desk.Revision();
			Play(Desk, 1.5, 1.0 / 60.0);

			TestEqual(TEXT("The transport held"), Desk.Seconds(), 10.0);
			TestEqual(TEXT("The clock ran on with the world's time"), Desk.Frame().DeviceSeconds.Value, 11.5, 1e-6);
			TestTrue(TEXT("The desk shows something new while a held head strobes"), Desk.Revision() > Before);

			Desk.SetTransport(TransportAt(10.0, true));
			Play(Desk, 2.0, 1.0 / 60.0);

			TestEqual(TEXT("The clock ran on with the show"), Desk.Frame().DeviceSeconds.Value, 13.5, 1e-6);

			Desk.SetTransport(TransportAt(30.0, false));

			TestEqual(TEXT("A jump sets the clock to the moment"), Desk.Frame().DeviceSeconds.Value, 30.0, 1e-9);
		});

		It(TEXT("stands still in a capture's hold, every head at the moment alike however long the world ran before the frame is read"), [this]() {
			// A look that never comes to rest: every head strobing and
			// turning its gobo, its prism and its animation wheel.
			FPerihelionFixtureParameters Spinning;
			Spinning.ShutterMode = EPerihelionShutterMode::Strobe;
			Spinning.StrobeRate = FPerihelionNumbers::Hard(7.0);
			Spinning.RotatingGobo = FPerihelionCounts::Hard(2);
			Spinning.RotatingGoboSpeed = FPerihelionNumbers::Hard(200.0);
			Spinning.Prism = EPerihelionPrism::Circular;
			Spinning.PrismSpeed = FPerihelionNumbers::Hard(-150.0);
			Spinning.AnimationWheel = FPerihelionNumbers::Hard(1.0);
			Spinning.AnimationWheelSpeed = FPerihelionNumbers::Hard(90.0);

			FPerihelionFixtures Everyone;

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				FPerihelionFixture& Fixture = Everyone.Fixtures.AddDefaulted_GetRef();
				Fixture.Id = Id;
				Fixture.Parameters = Spinning;
			}

			// One desk is programmed before it jumps to the moment and is read at once; the other jumps first, is
			// programmed in the hold and runs on for seconds in uneven frames.
			constexpr double Moment = 41.3;
			FDesk Quick;
			Quick.SetFixtures(Everyone);
			Quick.SetTransport(TransportAt(Moment, false));
			Quick.Freeze();
			Quick.Advance(1.0 / 60.0);

			FDesk Slow;
			Slow.SetTransport(TransportAt(Moment, false));
			Slow.Freeze();
			Play(Slow, 2.5, 1.0 / 30.0);
			Slow.SetFixtures(Everyone);
			Play(Slow, 6.1, 1.0 / 23.0);

			const uint64 Before = Slow.Revision();
			Play(Slow, 1.0, 1.0 / 60.0);
			TestEqual(TEXT("The desk shows nothing new while a capture holds"), Slow.Revision(), Before);
			TestEqual(TEXT("The transport held"), Slow.Seconds(), Moment);

			const FShowFrame QuickFrame = Quick.Frame();
			const FShowFrame SlowFrame = Slow.Frame();
			int32 Differing = 0;

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				const FFixtureState& A = QuickFrame.Fixtures[Id];
				const FFixtureState& B = SlowFrame.Fixtures[Id];
				const bool bIsAlike = A.Pan == B.Pan && A.Tilt == B.Tilt && A.Dimmer == B.Dimmer && A.Shutter == B.Shutter && A.ShutterMode == B.ShutterMode && A.StrobeRate == B.StrobeRate && A.ColorWheel == B.ColorWheel && A.Zoom == B.Zoom &&
									  A.Iris == B.Iris && A.RotatingGobo == B.RotatingGobo && A.RotatingGoboAngle == B.RotatingGoboAngle && A.StaticGobo == B.StaticGobo && A.AnimationWheel == B.AnimationWheel &&
									  A.AnimationWheelAngle == B.AnimationWheelAngle && A.Prism == B.Prism && A.PrismAngle == B.PrismAngle && A.PrismInsertion == B.PrismInsertion && A.Flashed == B.Flashed;

				if (!bIsAlike)
				{
					AddError(FString::Printf(TEXT("Head %d differs: gobo %.6f / %.6f, prism %.6f / %.6f, wheel %.6f / %.6f, flash %.6f / %.6f"), Id, A.RotatingGoboAngle, B.RotatingGoboAngle, A.PrismAngle, B.PrismAngle, A.AnimationWheelAngle,
						B.AnimationWheelAngle, A.Flashed, B.Flashed));

					if (++Differing == 5)
					{
						return;
					}
				}
			}

			TestEqual(TEXT("The strobe's clock is the moment, so the flash's phase is the moment's"), SlowFrame.DeviceSeconds.Value, Moment, 1e-9);
		});

		It(TEXT("leaves a capture's hold when the transport is set, and runs on in the world's time again"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(10.0, false));
			Desk.Freeze();
			FPerihelionFixtureParameters Strobing;
			Strobing.ShutterMode = EPerihelionShutterMode::Strobe;
			Strobing.StrobeRate = FPerihelionNumbers::Hard(10.0);
			Desk.SetFixtures(Programming(ApronHead, Strobing));
			Play(Desk, 1.5, 1.0 / 60.0);

			TestEqual(TEXT("Frozen, the clock stands at the moment"), Desk.Frame().DeviceSeconds.Value, 10.0, 1e-9);

			Desk.SetTransport(TransportAt(10.0, false));
			Play(Desk, 1.5, 1.0 / 60.0);

			TestEqual(TEXT("Held by the desk, the clock runs on with the world's time"), Desk.Frame().DeviceSeconds.Value, 11.5, 1e-6);
		});

		It(TEXT("comes to rest, after which the desk shows nothing new while it is held"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(20.0, false));
			// The eye of a person's View takes longer to get used to a held look than any head does to its mark.
			Play(Desk, 20.0, 1.0 / 60.0);

			const uint64 Before = Desk.Revision();
			Play(Desk, 1.0, 1.0 / 60.0);

			TestEqual(TEXT("Revision while every head rests"), Desk.Revision(), Before);
		});
	});

	It(TEXT("runs through many frames at once to where it comes one by one, to the bit"), [this]() {
		constexpr int32 Steps = 200;
		const int32 First = ShowSteps::Nearest(44.0);
		TArray<FShowFrame> Asked;
		Asked.SetNum(Steps);

		for (int32 Step = 0; Step < Steps; ++Step)
		{
			Asked[Step] = Score::RigFrom(Score::StateAt(ShowSteps::MomentOf(First + Step)));
		}

		FRigMechanics OneByOne;
		OneByOne.Settle(MakeArrayView(Asked[0].Fixtures.GetData(), FixtureCount), FDeviceSeconds(44.0));
		FRigMechanics AtOnce = OneByOne;
		AtOnce.RunThrough(Asked);

		for (const FShowFrame& Frame : Asked)
		{
			OneByOne.Run(MakeArrayView(Frame.Fixtures.GetData(), FixtureCount));
		}

		FShowFrame ByOne = Asked.Last();
		FShowFrame Together = Asked.Last();
		OneByOne.Show(MakeArrayView(ByOne.Fixtures.GetData(), FixtureCount), 0.5 * FRigMechanics::StepSeconds);
		AtOnce.Show(MakeArrayView(Together.Fixtures.GetData(), FixtureCount), 0.5 * FRigMechanics::StepSeconds);
		TestTrue(TEXT("The heads"), Together.Fixtures == ByOne.Fixtures);
		TestTrue(TEXT("Some are on their way"), Together.Fixtures != Asked.Last().Fixtures);
		TestTrue(TEXT("Their clock"), AtOnce.ClockAt(0.0) - OneByOne.ClockAt(0.0) == 0.0);
	});

	It(TEXT("costs the game thread little for all of the rig's heads"), [this]() {
		FDesk Desk;
		Desk.SetTransport(TransportAt(0.0, true));
		Play(Desk, 1.0, 1.0 / 60.0);

		const Yardstick::FCost Frame = Yardstick::Of([&Desk]() {
			Desk.Advance(1.0 / 60.0);
			const FShowFrame Shown = Desk.Frame();
			check(Shown.Fixtures.Num() == FixtureCount);
		});
		// Two thirds of the most a step may take, which has the dearest pictures in it.
		constexpr double Most = Yardstick::MostOfDeskStep * 2.0 / 3.0;
		AddInfo(FString::Printf(TEXT("A frame of the desk with %d heads: %.2f yardsticks, %.3f ms"), FixtureCount, Frame.Yardsticks, Frame.Milliseconds));
		TestTrue(FString::Printf(TEXT("%.2f yardsticks a frame"), Frame.Yardsticks), Frame.Yardsticks < Most);
	});
}

#endif

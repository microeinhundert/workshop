#include "Misc/AutomationTest.h"

#include "FixturePersonality.h"
#include "HAL/PlatformTime.h"
#include "Mechanics.h"
#include "RigLayout.h"
#include "Score.h"
#include "Stage/Desk.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/** A transport at a moment, playing at the score's rate or held. */
	FPerihelionTransport TransportAt(const double Seconds, const bool bIsPlaying)
	{
		FPerihelionTransport Transport;
		Transport.Seconds = Seconds;
		Transport.bIsPlaying = bIsPlaying;

		return Transport;
	}

	/** A command that programs one head, by its id. */
	FPerihelionFixtures Programming(const int32 Id, const FPerihelionFixtureParameters& Parameters)
	{
		FPerihelionFixture Fixture;
		Fixture.Id = Id;
		Fixture.Parameters = Parameters;

		FPerihelionFixtures Fixtures;
		Fixtures.Fixtures.Add(Fixture);

		return Fixtures;
	}

	/** Advances a desk by a span of seconds in frames of a given length, the last one shorter where the span is not a whole number of them. */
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

	/** An apron head, which stands on the deck, so no carrier moves it. */
	constexpr int32 ApronHead = 3;
}

BEGIN_DEFINE_SPEC(FHeadMechanicsSpec, "Perihelion.HeadMechanics", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FHeadMechanicsSpec)

void FHeadMechanicsSpec::Define()
{
	using namespace Perihelion;

	const FFixtureSpeeds& Speeds = Personalities::Profile.Speeds;

	Describe(TEXT("Playing the score"), [this]() {
		It(TEXT("shows every head alike at a moment, whether the stage played up to it at 30 or at 144 frames a second"), [this]() {
			FDesk Slow;
			FDesk Fast;
			Slow.SetTransport(TransportAt(20.0, true));
			Fast.SetTransport(TransportAt(20.0, true));
			Play(Slow, 7.3, 1.0 / 30.0);
			Play(Fast, 7.3, 1.0 / 144.0);

			const FShowFrame SlowFrame = Slow.Frame();
			const FShowFrame FastFrame = Fast.Frame();
			double Furthest = 0.0;

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				const FFixtureState& A = SlowFrame.Fixtures[Id];
				const FFixtureState& B = FastFrame.Fixtures[Id];
				Furthest = FMath::Max(Furthest, FMath::Max(FMath::Abs(A.Pan - B.Pan), FMath::Abs(A.Tilt - B.Tilt)));
				Furthest = FMath::Max(Furthest, FMath::Max(FMath::Abs(A.Dimmer - B.Dimmer), FMath::Abs(A.Zoom - B.Zoom)));
				Furthest = FMath::Max(Furthest, FMath::Max(FMath::Abs(A.Cyan - B.Cyan), FMath::Abs(A.Magenta - B.Magenta)));
			}

			TestTrue(FString::Printf(TEXT("The largest difference, %g, is a rounding's"), Furthest), Furthest < 1e-6);
		});

		It(TEXT("lands a jump with the heads where playing up to the moment has them, within what the pre-roll bounds"), [this]() {
			for (const double Moment : {12.0, 31.25, 49.7, 77.0})
			{
				FDesk Played;
				FDesk Jumped;
				Played.SetTransport(TransportAt(Moment - 9.0, true));
				Play(Played, 9.0, 1.0 / 60.0);
				Jumped.SetTransport(TransportAt(Moment, true));

				const FShowFrame PlayedFrame = Played.Frame();
				const FShowFrame JumpedFrame = Jumped.Frame();
				double Aim = 0.0;
				double Level = 0.0;

				for (int32 Id = 0; Id < FixtureCount; ++Id)
				{
					// Two histories may wind a head's pan a turn apart; the beam is the same.
					const double Pan = FMath::Abs(FRotator::NormalizeAxis(PlayedFrame.Fixtures[Id].Pan - JumpedFrame.Fixtures[Id].Pan));
					Aim = FMath::Max(Aim, FMath::Max(Pan, FMath::Abs(PlayedFrame.Fixtures[Id].Tilt - JumpedFrame.Fixtures[Id].Tilt)));
					Level = FMath::Max(Level, FMath::Abs(PlayedFrame.Fixtures[Id].Dimmer - JumpedFrame.Fixtures[Id].Dimmer));
				}

				TestTrue(FString::Printf(TEXT("At %.2f s the aims differ by %.4f°"), Moment, Aim), Aim < 0.5);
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
		It(TEXT("moves from where it is at the head's acceleration and top speed, and arrives in the least time they allow"), [this, Speeds]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			FPerihelionFixtureParameters Rest;
			Rest.Pan = -120.0;
			Rest.Tilt = 60.0;
			Desk.SetFixtures(Programming(ApronHead, Rest));
			Play(Desk, 5.0, 1.0 / 60.0);

			TestEqual(TEXT("Settled pan"), Desk.Frame().Fixtures[ApronHead].Pan, -120.0, 1e-6);

			// 60° is reached only one way: its other turns, -300° and 420°, lie past the head's 270°.
			FPerihelionFixtureParameters Swing;
			Swing.Pan = 60.0;
			Desk.SetFixtures(Programming(ApronHead, Swing));
			Play(Desk, 0.1, 1.0 / 60.0);

			// A tenth of a second from rest at 720°/s² covers 3.6°.
			TestEqual(TEXT("Pan after 0.1 s"), Desk.Frame().Fixtures[ApronHead].Pan, -120.0 + 0.5 * Speeds.Pan.Acceleration * 0.01, 1e-3);

			Play(Desk, Mechanics::TravelSeconds(180.0, Speeds.Pan) - 0.1 - 0.05, 1.0 / 60.0);
			TestTrue(TEXT("Not there just before its time"), Desk.Frame().Fixtures[ApronHead].Pan < 60.0 - 0.1);

			Play(Desk, 0.05, 1.0 / 60.0);
			TestEqual(TEXT("There at its time"), Desk.Frame().Fixtures[ApronHead].Pan, 60.0, 1e-3);
		});

		It(TEXT("pans at a fraction of its top speed at a lower move speed"), [this, Speeds]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			FPerihelionFixtureParameters Rest;
			Rest.Pan = 0.0;
			Desk.SetFixtures(Programming(ApronHead, Rest));
			Play(Desk, 5.0, 1.0 / 60.0);

			// 150° is nearer than its other turn, -210°.
			FPerihelionFixtureParameters Swing;
			Swing.Pan = 150.0;
			Swing.MoveSpeed = 0.1;
			Desk.SetFixtures(Programming(ApronHead, Swing));
			Play(Desk, 2.0, 1.0 / 60.0);

			// 24°/s reached in a thirtieth of a second: about 47.6° in two seconds.
			const double Expected = 24.0 * 2.0 - 24.0 * 24.0 / (2.0 * Speeds.Pan.Acceleration);
			TestEqual(TEXT("Pan after 2 s at a tenth of the speed"), Desk.Frame().Fixtures[ApronHead].Pan, Expected, 1e-3);
		});

		It(TEXT("takes the shorter way to a pan the head reaches two ways"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			FPerihelionFixtureParameters Rest;
			Rest.Pan = 170.0;
			Desk.SetFixtures(Programming(ApronHead, Rest));
			Play(Desk, 5.0, 1.0 / 60.0);

			const double Before = Desk.Frame().Fixtures[ApronHead].Pan;
			FPerihelionFixtureParameters Across;
			Across.Pan = -170.0;
			Desk.SetFixtures(Programming(ApronHead, Across));
			Play(Desk, 5.0, 1.0 / 60.0);

			const double After = Desk.Frame().Fixtures[ApronHead].Pan;
			TestEqual(TEXT("It points where -170° does"), FRotator::NormalizeAxis(After), -170.0, 1e-6);
			TestEqual(TEXT("It turned 20°, not 340°"), FMath::Abs(After - Before), 20.0, 1e-6);
		});

		It(TEXT("stops its tilt at 135° from the base's axis"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			FPerihelionFixtureParameters Over;
			Over.Tilt = 170.0;
			Desk.SetFixtures(Programming(ApronHead, Over));
			Play(Desk, 5.0, 1.0 / 60.0);

			TestEqual(TEXT("Tilt"), Desk.Frame().Fixtures[ApronHead].Tilt, 135.0, 1e-6);
		});

		It(TEXT("turns its colour wheel through the slots between, and snaps its shutter at once"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			FPerihelionFixtureParameters Open;
			Open.ColorWheel = 0.0;
			Open.Dimmer = 1.0;
			Desk.SetFixtures(Programming(ApronHead, Open));
			Play(Desk, 5.0, 1.0 / 60.0);

			FPerihelionFixtureParameters Fifth;
			Fifth.ColorWheel = 5.0;
			Fifth.Shutter = 0.0;
			Desk.SetFixtures(Programming(ApronHead, Fifth));
			Play(Desk, 1.0 / 60.0, 1.0 / 60.0);

			TestEqual(TEXT("Shutter closed in one frame"), Desk.Frame().Fixtures[ApronHead].Shutter, 0.0);

			bool bPassedThird = false;

			for (int32 Step = 0; Step < 60; ++Step)
			{
				Desk.Advance(1.0 / 120.0);
				const double Wheel = Desk.Frame().Fixtures[ApronHead].ColorWheel;
				bPassedThird |= Wheel > 2.5 && Wheel < 3.5;
			}

			TestTrue(TEXT("The wheel passed slot 3"), bPassedThird);
			TestEqual(TEXT("The wheel is on slot 5"), Desk.Frame().Fixtures[ApronHead].ColorWheel, 5.0, 1e-6);
		});

		It(TEXT("reports where its animation wheel has turned, at the speed it spins"), [this, Speeds]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(1.0, false));
			const double Speed = Speeds.AnimationRotation.Speed / 2.0;
			FPerihelionFixtureParameters Spinning;
			Spinning.AnimationWheel = 1.0;
			Spinning.AnimationWheelSpeed = Speed;
			Desk.SetFixtures(Programming(ApronHead, Spinning));
			Play(Desk, 5.0, 1.0 / 60.0);

			constexpr double Seconds = 0.35;
			const double Before = Desk.Frame().Fixtures[ApronHead].AnimationWheelAngle;
			Play(Desk, Seconds, 1.0 / 60.0);
			const double After = Desk.Frame().Fixtures[ApronHead].AnimationWheelAngle;

			TestTrue(FString::Printf(TEXT("The angle %.3f° within a turn"), After), After >= 0.0 && After < 360.0);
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
			Strobing.StrobeRate = 10.0;
			Desk.SetFixtures(Programming(ApronHead, Strobing));

			const uint64 Before = Desk.Revision();
			Play(Desk, 1.5, 1.0 / 60.0);

			TestEqual(TEXT("The transport held"), Desk.Seconds(), 10.0);
			TestEqual(TEXT("The clock ran on with the world's time"), Desk.Frame().Fixtures[ApronHead].StrobeSeconds, 11.5, 1e-6);
			TestTrue(TEXT("The desk shows something new while a held head strobes"), Desk.Revision() > Before);

			Desk.SetTransport(TransportAt(10.0, true));
			Play(Desk, 2.0, 1.0 / 60.0);

			TestEqual(TEXT("The clock ran on with the show"), Desk.Frame().Fixtures[ApronHead].StrobeSeconds, 13.5, 1e-6);

			Desk.SetTransport(TransportAt(30.0, false));

			TestEqual(TEXT("A jump sets the clock to the moment"), Desk.Frame().Fixtures[ApronHead].StrobeSeconds, 30.0, 1e-9);

			FPerihelionFixtureParameters Steady;
			Steady.ShutterMode = EPerihelionShutterMode::Steady;
			Desk.SetFixtures(Programming(ApronHead, Steady));

			TestEqual(TEXT("A steady shutter's clock"), Desk.Frame().Fixtures[ApronHead].StrobeSeconds, 0.0);
		});

		It(TEXT("stands still in a capture's hold, every head at the moment alike however long the world ran before the frame is read"), [this]() {
			// A look that never comes to rest: every head strobing and turning its gobo, its prism and its animation wheel.
			FPerihelionFixtureParameters Spinning;
			Spinning.ShutterMode = EPerihelionShutterMode::Strobe;
			Spinning.StrobeRate = 7.0;
			Spinning.RotatingGobo = 2;
			Spinning.RotatingGoboSpeed = 200.0;
			Spinning.Prism = EPerihelionPrism::Circular;
			Spinning.PrismSpeed = -150.0;
			Spinning.AnimationWheel = 1.0;
			Spinning.AnimationWheelSpeed = 90.0;

			FPerihelionFixtures Everyone;

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				FPerihelionFixture& Fixture = Everyone.Fixtures.AddDefaulted_GetRef();
				Fixture.Id = Id;
				Fixture.Parameters = Spinning;
			}

			// One desk is programmed before it jumps to the moment and is read at once; the other jumps first, is programmed in the hold and runs on for seconds in uneven frames.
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
									  A.AnimationWheelAngle == B.AnimationWheelAngle && A.Prism == B.Prism && A.PrismAngle == B.PrismAngle && A.PrismInsertion == B.PrismInsertion && A.StrobeSeconds == B.StrobeSeconds;

				if (!bIsAlike)
				{
					AddError(FString::Printf(TEXT("Head %d differs: gobo %.6f / %.6f, prism %.6f / %.6f, wheel %.6f / %.6f, strobe clock %.6f / %.6f"), Id, A.RotatingGoboAngle, B.RotatingGoboAngle, A.PrismAngle, B.PrismAngle, A.AnimationWheelAngle,
						B.AnimationWheelAngle, A.StrobeSeconds, B.StrobeSeconds));

					if (++Differing == 5)
					{
						return;
					}
				}
			}

			TestEqual(TEXT("The strobe's clock is the moment, so the flash's phase is the moment's"), SlowFrame.Fixtures[ApronHead].StrobeSeconds, Moment, 1e-9);
		});

		It(TEXT("leaves a capture's hold when the transport is set, and runs on in the world's time again"), [this]() {
			FDesk Desk;
			Desk.SetTransport(TransportAt(10.0, false));
			Desk.Freeze();
			FPerihelionFixtureParameters Strobing;
			Strobing.ShutterMode = EPerihelionShutterMode::Strobe;
			Strobing.StrobeRate = 10.0;
			Desk.SetFixtures(Programming(ApronHead, Strobing));
			Play(Desk, 1.5, 1.0 / 60.0);

			TestEqual(TEXT("Frozen, the clock stands at the moment"), Desk.Frame().Fixtures[ApronHead].StrobeSeconds, 10.0, 1e-9);

			Desk.SetTransport(TransportAt(10.0, false));
			Play(Desk, 1.5, 1.0 / 60.0);

			TestEqual(TEXT("Held by the desk, the clock runs on with the world's time"), Desk.Frame().Fixtures[ApronHead].StrobeSeconds, 11.5, 1e-6);
		});

		It(TEXT("comes to rest, after which the desk shows nothing new while it is held"), [this]() {
			// Act 1, whose lasers are dark: a lit laser's scanners change what a held stage shows (LaserBeamsSpec).
			FDesk Desk;
			Desk.SetTransport(TransportAt(20.0, false));
			Play(Desk, 5.0, 1.0 / 60.0);

			const uint64 Before = Desk.Revision();
			Play(Desk, 1.0, 1.0 / 60.0);

			TestEqual(TEXT("Revision while every head rests"), Desk.Revision(), Before);
		});
	});

	It(TEXT("costs the game thread little for all of the rig's heads"), [this]() {
		FDesk Desk;
		Desk.SetTransport(TransportAt(0.0, true));
		Play(Desk, 1.0, 1.0 / 60.0);

		constexpr int32 Frames = 300;
		const double Start = FPlatformTime::Seconds();

		for (int32 Frame = 0; Frame < Frames; ++Frame)
		{
			Desk.Advance(1.0 / 60.0);
			const FShowFrame Shown = Desk.Frame();
			check(Shown.Fixtures.Num() == FixtureCount);
		}

		const double Milliseconds = (FPlatformTime::Seconds() - Start) * 1000.0 / Frames;
		AddInfo(FString::Printf(TEXT("A frame of the desk with %d heads: %.3f ms"), FixtureCount, Milliseconds));
		TestTrue(FString::Printf(TEXT("%.3f ms a frame"), Milliseconds), Milliseconds < 2.0);
	});
}

#endif

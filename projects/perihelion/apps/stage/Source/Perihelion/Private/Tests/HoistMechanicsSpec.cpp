#include "Misc/AutomationTest.h"

#include "Fixtures/HoistMechanics.h"
#include "Stage/Desk.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * The fastest a variable-speed chain hoist of a touring show lifts a truss, metres
	 * a second: a CyberHoist II CH0500S by its product sheet (Ampco Flashlight).
	 */
	constexpr double HoistSpeed = 0.467;

	/**
	 * The hardest that hoist starts and stops, metres a second squared.
	 */
	constexpr double HoistAcceleration = 0.933;

	/**
	 * How far out from the middle of a rail or flown batten each of its two hoists is pinned, metres.
	 */
	constexpr double HoistReach = 4.0;

	/**
	 * The frames these specs draw the stage in, seconds: one per step of the desk, so a frame's change is a step's.
	 */
	constexpr double FrameSeconds = 1.0 / 44.0;

	/**
	 * The flown batten these specs move.
	 */
	constexpr int32 Batten = 13;

	/**
	 * A desk at a moment of the opening, where the battens hold their trim, held or playing.
	 */
	void Open(Perihelion::FDesk& Desk, const bool bIsPlaying)
	{
		FPerihelionTransport Transport;
		Transport.Seconds = 13.2;
		Transport.bIsPlaying = bIsPlaying;
		Desk.SetTransport(Transport);
	}

	/**
	 * Sends the batten to a height and tilt.
	 */
	void Send(Perihelion::FDesk& Desk, const double Height, const double Tilt)
	{
		FPerihelionTruss Truss;
		Truss.Index = Batten;
		Truss.Parameters.Height = Height;
		Truss.Parameters.Tilt = Tilt;
		Desk.SetTrusses({{}, {Truss}});
	}

	/**
	 * The height one of the batten's hoists holds it at as the stage shows it, metres.
	 */
	double PinOf(const Perihelion::FShowFrame& Frame, const double Side)
	{
		return Frame.Flown[Batten].Height + Side * HoistReach * FMath::Sin(FMath::DegreesToRadians(Frame.Flown[Batten].Tilt));
	}

	/**
	 * How fast and how hard one of the batten's hoists moved at most
	 * over a run of frames, metres a second and a second squared.
	 */
	struct FRide
	{
		/**
		 * The most speed.
		 */
		double Speed = 0.0;

		/**
		 * The most change of speed.
		 */
		double Acceleration = 0.0;
	};

	/**
	 * Gives a desk a command and runs it for a span, watching the batten's two
	 * hoists from before the command on, so a batten that jumps with it shows.
	 */
	FRide Watch(Perihelion::FDesk& Desk, const double Seconds, const TFunctionRef<void()>& Command)
	{
		FRide Ride;
		double Last[2] = {PinOf(Desk.Frame(), -1.0), PinOf(Desk.Frame(), 1.0)};
		TOptional<double> LastSpeed[2];
		Command();

		for (int32 Frame = 0; Frame < FMath::RoundToInt32(Seconds / FrameSeconds); ++Frame)
		{
			Desk.Advance(FrameSeconds);
			const Perihelion::FShowFrame Shown = Desk.Frame();

			for (int32 End = 0; End < 2; ++End)
			{
				const double Height = PinOf(Shown, End == 0 ? -1.0 : 1.0);
				const double Speed = (Height - Last[End]) / FrameSeconds;
				Ride.Speed = FMath::Max(Ride.Speed, FMath::Abs(Speed));
				Ride.Acceleration = FMath::Max(Ride.Acceleration, FMath::Abs(Speed - LastSpeed[End].Get(Speed)) / FrameSeconds);
				Last[End] = Height;
				LastSpeed[End] = Speed;
			}
		}

		return Ride;
	}

	/**
	 * Runs a desk on for a span and watches the batten's two hoists.
	 */
	FRide Watch(Perihelion::FDesk& Desk, const double Seconds)
	{
		return Watch(Desk, Seconds, [] {});
	}
}

/**
 * The trusses and the baffles on their hoists, watched through the desk:
 * how they follow the Director and the score, and how a jump lands them.
 */
BEGIN_DEFINE_SPEC(FHoistMechanicsSpec, "Perihelion.HoistMechanics", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * Tests that a ride stayed within what a hoist lifts at, to the rounding of a difference of heights over a step.
 */
void TestLifted(const TCHAR* const What, const FRide& Ride)
{
	TestTrue(FString::Printf(TEXT("%s at %.4f m/s at most"), What, Ride.Speed), Ride.Speed <= HoistSpeed + 1e-6);
	TestTrue(FString::Printf(TEXT("%s at %.4f m/s² at most"), What, Ride.Acceleration), Ride.Acceleration <= HoistAcceleration * 1.001);
}

END_DEFINE_SPEC(FHoistMechanicsSpec)

void FHoistMechanicsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("takes a batten the Director sends six metres down there at a chain hoist's speed, level or tilted, and stops on it"), [this]() {
		FDesk Desk;
		Open(Desk, false);
		const double Before = Desk.Frame().Flown[Batten].Height;

		TestLifted(TEXT("Sent down"), Watch(Desk, 12.0, [&Desk, Before] {
			Send(Desk, Before - 6.0, 20.0);
		}));
		TestTrue(TEXT("Still on its way after 12 s: the 6 m take over 12.8"), Desk.Frame().Flown[Batten].Height > Before - 5.9);

		TestLifted(TEXT("Arriving"), Watch(Desk, 12.0));
		TestEqual(TEXT("Its height"), Desk.Frame().Flown[Batten].Height, Before - 6.0, 1e-9);
		TestEqual(TEXT("Its tilt"), Desk.Frame().Flown[Batten].Tilt, 20.0, 1e-9);
	});

	It(TEXT("turns a batten round on its way without a jolt when the Director changes its mind"), [this]() {
		FDesk Desk;
		Open(Desk, false);
		const double Before = Desk.Frame().Flown[Batten].Height;
		Send(Desk, Before - 6.0, 0.0);
		Watch(Desk, 5.0);

		TestLifted(TEXT("Turning round"), Watch(Desk, 20.0, [&Desk, Before] {
			Send(Desk, Before, 0.0);
		}));
		TestEqual(TEXT("Back where it was"), Desk.Frame().Flown[Batten].Height, Before, 1e-9);
	});

	It(TEXT("takes a batten the Director lets go of back into the playing score, and leaves it there"), [this]() {
		FDesk Desk;
		Open(Desk, true);
		TestLifted(TEXT("Held over the breakdown's flight"), Watch(Desk, 14.0, [&Desk] {
			Send(Desk, 9.0, 0.0);
		}));
		TestLifted(TEXT("Let go of"), Watch(Desk, 30.0, [&Desk] {
			Desk.Release({{EPerihelionChannel::Trusses}});
		}));

		TestEqual(TEXT("The score's height"), Desk.Frame().Flown[Batten].Height, Desk.Targets().Flown[Batten].Height, 0.001);
		TestEqual(TEXT("The score's tilt"), Desk.Frame().Flown[Batten].Tilt, Desk.Targets().Flown[Batten].Tilt, 0.01);
	});

	It(TEXT("lowers the baffles the Director flies in, instead of having them there at once"), [this]() {
		FDesk Desk;
		Open(Desk, false);
		FPerihelionShowParameters Show;
		Show.bAreBafflesFlownIn = true;
		Desk.SetShow(Show);
		TestEqual(TEXT("None with the command"), Desk.Frame().Show.BafflesDown, 0.0, 0.001);

		Watch(Desk, 1.0);
		// Half a second to its speed and half a second at it: 0.35 of their 2.56 m.
		TestEqual(TEXT("Down after a second"), Desk.Frame().Show.BafflesDown, 0.137, 0.01);

		Watch(Desk, 9.0);
		TestEqual(TEXT("In after ten"), Desk.Frame().Show.BafflesDown, 1.0);
	});

	It(TEXT("runs through many steps at once to where it comes one by one, to the bit"), [this]() {
		constexpr int32 Steps = 600;
		TArray<Perihelion::FHoistMechanics::FHeights> FromLast;
		FromLast.SetNum(Steps);

		// Each hoist is sent elsewhere every few seconds, at times
		// of its own, and some while they are still on their way.
		for (int32 Step = 0; Step < Steps; ++Step)
		{
			for (int32 Line = 0; Line < Perihelion::FHoistMechanics::LineCount; ++Line)
			{
				FromLast[Steps - 1 - Step][Line] = 6.0 + (Step / (90 + Line) * 7 + Line) % 5;
			}
		}

		for (Perihelion::FHoistMechanics& AtOnce : Perihelion::FHoistMechanics::Extremes())
		{
			Perihelion::FHoistMechanics OneByOne = AtOnce;
			AtOnce.RunThrough(FromLast, FrameSeconds);

			for (int32 Back = Steps - 1; Back >= 0; --Back)
			{
				OneByOne.Run(FromLast[Back], FrameSeconds);
			}

			TestTrue(TEXT("Where they hang"), AtOnce.HeightsAt(0.0) == OneByOne.HeightsAt(0.0));
			TestTrue(TEXT("How they move"), AtOnce.HeightsAt(1.0) == OneByOne.HeightsAt(1.0));
		}
	});

	It(TEXT("lands a jump, and a held moment's command under a capture, with the trusses where they are asked to hang"), [this]() {
		FDesk Desk;
		Open(Desk, false);
		TestEqual(TEXT("The jump"), Desk.Frame().Flown[Batten].Height, Desk.Targets().Flown[Batten].Height, 1e-9);

		Desk.Freeze();
		Send(Desk, 9.0, 5.0);
		TestEqual(TEXT("The frozen moment's batten"), Desk.Frame().Flown[Batten].Height, 9.0, 1e-9);
		TestEqual(TEXT("Its tilt"), Desk.Frame().Flown[Batten].Tilt, 5.0, 1e-9);
	});

	It(TEXT("hangs the score's own trusses where the score has them, to a millimetre, at every frame of the show"), [this]() {
		FDesk Desk;
		Open(Desk, true);
		double Furthest = 0.0;

		for (int32 Frame = 0; Frame < 90 * 30; ++Frame)
		{
			Desk.Advance(1.0 / 30.0);
			const FShowFrame Shown = Desk.Frame();
			const FShowFrame Asked = Desk.Targets();
			// The baffles are 2.56 m high.
			Furthest = FMath::Max(Furthest, 2.56 * FMath::Abs(Shown.Show.BafflesDown - Asked.Show.BafflesDown));

			for (int32 Index = 0; Index < FlownBattenCount; ++Index)
			{
				Furthest = FMath::Max(Furthest, FMath::Abs(Shown.Flown[Index].Height - Asked.Flown[Index].Height));
			}

			for (int32 Index = 0; Index < RailCount; ++Index)
			{
				Furthest = FMath::Max(Furthest, FMath::Abs(Shown.Rails[Index].Height - Asked.Rails[Index].Height));
			}
		}

		TestTrue(FString::Printf(TEXT("%.6f m off at most"), Furthest), Furthest < 0.001);
	});
}

#endif

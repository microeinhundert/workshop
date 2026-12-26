#include "Misc/AutomationTest.h"

#include "Containers/Set.h"

#include "FixtureOptics.h"
#include "FixturePersonality.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "Score.h"
#include "Score/Wheels.h"
#include "Stage/Desk.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * A head of the rear truss that lights no jet, so it takes every breakup the truss takes.
	 */
	constexpr int32 TrussHead = 55 + 32;

	/**
	 * A head of the first rail, beside its middle.
	 */
	constexpr int32 RailHead = 120 + 1;

	/**
	 * The slot of the breakup the score gives the rear truss.
	 */
	constexpr int32 Slashes = 2;

	/**
	 * The frames a second a desk is played at.
	 */
	constexpr double FramesASecond = 60.0;

	/**
	 * The moment of a beat, seconds.
	 */
	double SecondsAt(const double Beat)
	{
		return Beat * 60.0 / Perihelion::Score::Tempo;
	}

	/**
	 * Has a desk's show stand or play at a beat.
	 */
	void Go(Perihelion::FDesk& Desk, const double Beat, const bool bIsPlaying)
	{
		FPerihelionTransport Transport;
		Transport.Seconds = SecondsAt(Beat);
		Transport.bIsPlaying = bIsPlaying;
		Desk.SetTransport(Transport);
	}

	/**
	 * Sets the same parameters on every head.
	 */
	void Hold(Perihelion::FDesk& Desk, const FPerihelionFixtureParameters& Parameters)
	{
		FPerihelionFixtures Command;

		for (int32 Group = 0; Group < Perihelion::FixtureGroupCount; ++Group)
		{
			FPerihelionFixture& Entry = Command.Fixtures.AddDefaulted_GetRef();
			Entry.Group = static_cast<EPerihelionFixtureGroup>(Group);
			Entry.Parameters = Parameters;
		}

		Desk.SetFixtures(Command);
	}

	/**
	 * The parameters that hold a dimmer.
	 */
	FPerihelionFixtureParameters Dimmed(const double Level)
	{
		FPerihelionFixtureParameters Parameters;
		Parameters.Dimmer = FPerihelionNumbers::Hard(Level);

		return Parameters;
	}

	/**
	 * What a desk played on shows of a head, frame by frame.
	 */
	struct FPlayed
	{
		/**
		 * The slots of the rotating gobo wheel that stood in its beam.
		 */
		TSet<int32> Slots;

		/**
		 * The prisms that stood in it.
		 */
		TSet<Perihelion::EPrism> Prisms;

		/**
		 * The largest step its light took from a frame to the next, a share of its full light.
		 */
		double LargestStep = 0.0;

		/**
		 * The largest step its gobo's angle took, degrees.
		 */
		double LargestTurn = 0.0;

		/**
		 * The narrowest its beam was, degrees.
		 */
		double NarrowestZoom = 90.0;
	};

	/**
	 * The light a head throws through its optical train, a share of its full light.
	 */
	double LightOf(const Perihelion::FFixtureState& Head)
	{
		using namespace Perihelion;

		const FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(Head, Personalities::Profile);

		return RigLights::Output(Head) * RigLights::PassedShare(Image) * FixtureOptics::FluxShare(Image);
	}

	/**
	 * Plays a desk on by so many beats and watches a head.
	 */
	FPlayed Watch(Perihelion::FDesk& Desk, const int32 Head, const double Beats)
	{
		FPlayed Played;
		Perihelion::FFixtureState Before = Desk.Frame().Fixtures[Head];

		for (int32 Frame = 0; Frame < FMath::RoundToInt32(SecondsAt(Beats) * FramesASecond); ++Frame)
		{
			Desk.Advance(1.0 / FramesASecond);
			const Perihelion::FFixtureState Now = Desk.Frame().Fixtures[Head];
			Played.Slots.Add(Now.RotatingGobo);
			Played.Prisms.Add(Now.Prism);
			Played.LargestStep = FMath::Max(Played.LargestStep, FMath::Abs(LightOf(Now) - LightOf(Before)));
			Played.LargestTurn = FMath::Max(Played.LargestTurn, FMath::Abs(FMath::FindDeltaAngleDegrees(Before.RotatingGoboAngle, Now.RotatingGoboAngle)));
			Played.NarrowestZoom = FMath::Min(Played.NarrowestZoom, Now.Zoom);
			Before = Now;
		}

		return Played;
	}
}

/**
 * The rotating gobo wheel of a head whose light a client holds: it waits, since the show turns it under its own dark
 * cues, which the client's light no longer has.
 */
BEGIN_DEFINE_SPEC(FHeldWheelsSpec, "Perihelion.HeldWheels", EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter)

/**
 * Tests that a head stayed on a slot over what was played of it, with no step in its light.
 */
void TestWaits(const FString& Name, const FPlayed& Played, int32 Slot);

/**
 * Tests that two desks show the same rig: every head's slot, prism, angles, zoom and light.
 */
void TestAlike(const FString& Name, const Perihelion::FDesk& One, const Perihelion::FDesk& Other);

END_DEFINE_SPEC(FHeldWheelsSpec)

void FHeldWheelsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("waits open over the cues the show turns it under while a client holds the dimmer"), [this]() {
		FDesk Desk;
		Go(Desk, 40.0, true);
		Hold(Desk, Dimmed(1.0));
		Watch(Desk, TrussHead, 2.0);
		TestWaits(TEXT("From beat 42 to 64"), Watch(Desk, TrussHead, 22.0), 0);
	});

	It(TEXT("waits with the breakup in that stood in the beam, which turns on behind the zoom it needs, past the show's prism too"), [this]() {
		FDesk Desk;
		Go(Desk, 50.0, true);
		Hold(Desk, Dimmed(0.5));
		// The light itself rises here, to the dimmer the client sent.
		const FPlayed Taken = Watch(Desk, TrussHead, 3.0);
		TestTrue(TEXT("The slot as it is taken"), Taken.Slots.Num() == 1 && Taken.Slots.Contains(Slashes));
		const FPlayed Played = Watch(Desk, TrussHead, 73.0);

		TestWaits(TEXT("From beat 53 to 126"), Played, Slashes);
		TestTrue(TEXT("No prism behind it"), Played.Prisms.Num() == 1 && Played.Prisms.Contains(EPrism::None));
		// Half a minute a turn is a fifth of a degree a frame.
		TestTrue(FString::Printf(TEXT("Turns on by %.3f degrees a frame at most"), Played.LargestTurn), Played.LargestTurn > 0.1 && Played.LargestTurn < 0.4);
		TestTrue(FString::Printf(TEXT("%.2f degrees at the narrowest"), Played.NarrowestZoom), Played.NarrowestZoom > 11.9);
	});

	It(TEXT("lets the show's prism swing in behind an open wheel, which takes no light away"), [this]() {
		FDesk Desk;
		Go(Desk, 80.0, true);
		Hold(Desk, Dimmed(1.0));
		Watch(Desk, TrussHead, 2.0);
		const FPlayed Played = Watch(Desk, TrussHead, 14.0);

		TestWaits(TEXT("From beat 82 to 96"), Played, 0);
		TestTrue(TEXT("The prism came in"), Played.Prisms.Contains(EPrism::Circular));
	});

	It(TEXT("waits for a client that holds the shutter alone, by how far it opens, how it runs or how fast"), [this]() {
		FPerihelionFixtureParameters Opened;
		Opened.Shutter = FPerihelionNumbers::Hard(1.0);
		FPerihelionFixtureParameters Steadied;
		Steadied.ShutterMode = EPerihelionShutterMode::Steady;
		FPerihelionFixtureParameters Paced;
		Paced.StrobeRate = FPerihelionNumbers::Hard(2.0);

		for (const FPerihelionFixtureParameters& Parameters : {Opened, Steadied, Paced})
		{
			FDesk Desk;
			Go(Desk, 40.0, true);
			Hold(Desk, Parameters);
			const FPlayed Played = Watch(Desk, TrussHead, 24.0);
			TestTrue(TEXT("Open all along"), Played.Slots.Num() == 1 && Played.Slots.Contains(0));
		}
	});

	It(TEXT("keeps the slot of the first hold through every later command for the light"), [this]() {
		FDesk Desk;
		Go(Desk, 40.0, true);
		Hold(Desk, Dimmed(1.0));
		Watch(Desk, TrussHead, 10.0);
		Hold(Desk, Dimmed(0.4));
		FPerihelionFixtureParameters Opened;
		Opened.Shutter = FPerihelionNumbers::Hard(1.0);
		Hold(Desk, Opened);

		TestEqual(TEXT("The slot asked for at beat 50"), Desk.Targets().Fixtures[TrussHead].RotatingGobo, 0);
	});

	It(TEXT("goes on with the show where a client holds anything else"), [this]() {
		FDesk Desk;
		Go(Desk, 40.0, true);
		FPerihelionFixtureParameters Parameters;
		Parameters.Tilt = FPerihelionNumbers::Hard(30.0);
		Parameters.Zoom = FPerihelionNumbers::Hard(20.0);
		Hold(Desk, Parameters);
		Watch(Desk, TrussHead, 10.0);

		TestEqual(TEXT("The slot at beat 50"), Desk.Frame().Fixtures[TrussHead].RotatingGobo, Slashes);
	});

	It(TEXT("shows the gobo the client sends, before its hold of the light or after"), [this]() {
		constexpr int32 Own = 4;
		FPerihelionFixtureParameters Gobo;
		Gobo.RotatingGobo = FPerihelionCounts::Hard(Own);

		for (const bool bIsGoboFirst : {true, false})
		{
			FDesk Desk;
			Go(Desk, 40.0, true);
			Hold(Desk, bIsGoboFirst ? Gobo : Dimmed(1.0));
			Hold(Desk, bIsGoboFirst ? Dimmed(1.0) : Gobo);
			Watch(Desk, TrussHead, 2.0);
			TestWaits(TEXT("From beat 42 to 64"), Watch(Desk, TrussHead, 22.0), Own);
		}
	});

	It(TEXT("leaves the show's dimmer and zoom alone under a gobo the client sends"), [this]() {
		FPerihelionFixtureParameters Sent;
		Sent.Shutter = FPerihelionNumbers::Hard(1.0);
		Sent.RotatingGobo = FPerihelionCounts::Hard(4);
		FDesk Desk;
		Go(Desk, 40.0, false);
		Hold(Desk, Sent);
		Go(Desk, 50.0, false);
		const FFixtureState Held = Desk.Targets().Fixtures[TrussHead];

		FDesk Show;
		Go(Show, 50.0, false);
		const FFixtureState Free = Show.Targets().Fixtures[TrussHead];

		TestTrue(TEXT("The show lights the head"), Free.Dimmer > 0.0);
		TestEqual(TEXT("Dimmer"), Held.Dimmer, Free.Dimmer);
		TestEqual(TEXT("Zoom"), Held.Zoom, Free.Zoom);
	});

	It(TEXT("is all the score's while the score asks for the slot it waits at"), [this]() {
		const FRigFixture& Fixture = RigLayout::Fixtures()[TrussHead];
		const Score::FWheels Scored = Score::WheelsAt(100.0, Fixture);
		const Score::FWheels Waiting = Score::WheelsAt(100.0, Fixture, 0);

		TestTrue(TEXT("The score's prism is in"), Scored.Prism != EPrism::None);
		TestTrue(TEXT("Prism"), Waiting.Prism == Scored.Prism);
		TestEqual(TEXT("Prism angle"), Waiting.PrismAngle, Scored.PrismAngle);
		TestEqual(TEXT("Gain"), Waiting.Gain, Scored.Gain);
	});

	It(TEXT("is the show's again after a release, and waits anew for the next hold"), [this]() {
		FDesk Desk;
		Go(Desk, 40.0, true);
		Hold(Desk, Dimmed(1.0));
		Watch(Desk, TrussHead, 10.0);
		Desk.Release({});
		Watch(Desk, TrussHead, 2.0);
		TestEqual(TEXT("The slot after the release"), Desk.Frame().Fixtures[TrussHead].RotatingGobo, Slashes);

		Hold(Desk, Dimmed(1.0));
		Watch(Desk, TrussHead, 12.0);
		TestEqual(TEXT("The slot at beat 64"), Desk.Frame().Fixtures[TrussHead].RotatingGobo, Slashes);
	});

	It(TEXT("takes hold at the beat the client programmed just before, whether a frame came between or not"), [this]() {
		FPerihelionShowParameters Breakdown;
		Breakdown.Clock.Beat = 50.0;

		for (const int32 Frames : {0, 60})
		{
			FDesk Desk;
			Desk.SetShow(Breakdown);

			for (int32 Frame = 0; Frame < Frames; ++Frame)
			{
				Desk.Advance(1.0 / FramesASecond);
			}

			Hold(Desk, Dimmed(1.0));
			TestEqual(FString::Printf(TEXT("The slot asked for after %d frames"), Frames), Desk.Targets().Fixtures[TrussHead].RotatingGobo, Slashes);
		}
	});

	It(TEXT("reads from the score the slot each head really shows, on the performer's heads too"), [this]() {
		for (const double Beat : {10.0, 35.0, 50.0, 80.0, 100.0, 135.0, 150.0, 180.0})
		{
			FDesk Desk;
			Go(Desk, Beat, false);
			int32 Misread = 0;

			for (int32 Head = 0; Head < FixtureCount; ++Head)
			{
				Misread += Score::WheelsAt(Beat, RigLayout::Fixtures()[Head]).Gobo == Desk.Targets().Fixtures[Head].RotatingGobo ? 0 : 1;
			}

			TestEqual(FString::Printf(TEXT("Heads misread at beat %.0f"), Beat), Misread, 0);
		}
	});

	It(TEXT("changes nothing but the light on any head as the client takes hold"), [this]() {
		for (const double Beat : {10.0, 35.0, 50.0, 80.0, 100.0, 135.0, 150.0, 180.0})
		{
			FDesk Desk;
			Go(Desk, Beat, false);
			const FShowFrame Before = Desk.Targets();
			Hold(Desk, Dimmed(1.0));
			const FShowFrame After = Desk.Targets();
			int32 Held = 0;
			int32 Changed = 0;

			for (int32 Head = 0; Head < FixtureCount; ++Head)
			{
				FFixtureState Taken = After.Fixtures[Head];
				Held += Taken.Dimmer == 1.0 ? 1 : 0;
				Taken.Dimmer = Before.Fixtures[Head].Dimmer;
				Changed += Taken == Before.Fixtures[Head] ? 0 : 1;
			}

			TestEqual(FString::Printf(TEXT("Heads held at beat %.0f"), Beat), Held, FixtureCount);
			TestEqual(FString::Printf(TEXT("Heads changed at beat %.0f"), Beat), Changed, 0);
		}
	});

	It(TEXT("waits on a head whose truss the client holds too, which hangs from it as held"), [this]() {
		FPerihelionTruss Rail;
		Rail.Index = 0;
		Rail.Parameters.Height = 8.0;
		FPerihelionTrusses Trusses;
		Trusses.Rails.Add(Rail);

		FDesk Desk;
		Go(Desk, 20.0, false);
		Desk.SetTrusses(Trusses);
		Hold(Desk, Dimmed(1.0));
		Go(Desk, 40.0, false);
		const FFixtureState Waiting = Desk.Targets().Fixtures[RailHead];

		FDesk Show;
		Go(Show, 40.0, false);
		Show.SetTrusses(Trusses);
		const FFixtureState Free = Show.Targets().Fixtures[RailHead];

		TestEqual(TEXT("The slot"), Waiting.RotatingGobo, 0);
		TestTrue(TEXT("Where the show has another"), Free.RotatingGobo > 0);
		TestEqual(TEXT("Pan"), Waiting.Pan, Free.Pan, 1e-9);
		TestEqual(TEXT("Tilt"), Waiting.Tilt, Free.Tilt, 1e-9);
	});

	It(TEXT("shows a moment alike whether the show ran to it or jumped, past its start over too"), [this]() {
		FDesk Running;
		FDesk Jumping;

		for (FDesk* const Desk : {&Running, &Jumping})
		{
			Go(*Desk, 128.0, true);
			Hold(*Desk, Dimmed(0.6));
		}

		// Past the truss's last change, then past the loop into the breakdown: 80 beats are 37.5 s.
		for (const double Beat : {166.0, 208.0 - 192.0, 246.0 - 192.0})
		{
			while (FMath::Abs(Running.Seconds() - SecondsAt(Beat)) > 0.5 / FramesASecond)
			{
				Running.Advance(1.0 / FramesASecond);
			}

			FPerihelionTransport Transport;
			Transport.Seconds = Running.Seconds();
			Jumping.SetTransport(Transport);
			TestAlike(FString::Printf(TEXT("Beat %.0f"), Beat), Running, Jumping);
			TestEqual(FString::Printf(TEXT("The slot at beat %.0f"), Beat), Running.Frame().Fixtures[TrussHead].RotatingGobo, Slashes);
		}
	});
}

void FHeldWheelsSpec::TestWaits(const FString& Name, const FPlayed& Played, const int32 Slot)
{
	TestTrue(FString::Printf(TEXT("%s: slot %d alone"), *Name, Slot), Played.Slots.Num() == 1 && Played.Slots.Contains(Slot));
	TestTrue(FString::Printf(TEXT("%s: the light steps by %.4f at most"), *Name, Played.LargestStep), Played.LargestStep < 0.02);
}

void FHeldWheelsSpec::TestAlike(const FString& Name, const Perihelion::FDesk& One, const Perihelion::FDesk& Other)
{
	const Perihelion::FShowFrame First = One.Frame();
	const Perihelion::FShowFrame Second = Other.Frame();
	int32 Apart = 0;

	for (int32 Head = 0; Head < Perihelion::FixtureCount; ++Head)
	{
		const Perihelion::FFixtureState& Here = First.Fixtures[Head];
		const Perihelion::FFixtureState& There = Second.Fixtures[Head];
		const bool bIsTurnedAlike = FMath::Abs(FMath::FindDeltaAngleDegrees(Here.RotatingGoboAngle, There.RotatingGoboAngle)) < 0.01 && FMath::Abs(FMath::FindDeltaAngleDegrees(Here.PrismAngle, There.PrismAngle)) < 0.01;
		const bool bIsLitAlike = FMath::IsNearlyEqual(LightOf(Here), LightOf(There), 1e-3) && FMath::IsNearlyEqual(Here.Zoom, There.Zoom, 0.01);
		Apart += Here.RotatingGobo == There.RotatingGobo && Here.Prism == There.Prism && bIsTurnedAlike && bIsLitAlike ? 0 : 1;
	}

	TestEqual(Name + TEXT(": heads that differ"), Apart, 0);
}

#endif

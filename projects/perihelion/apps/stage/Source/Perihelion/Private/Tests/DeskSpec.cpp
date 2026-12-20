#include "Misc/AutomationTest.h"

#include "Stage/Desk.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/** A millisecond: how close a moment must be. */
	constexpr double Millisecond = 0.001;

	/** A transport held at a moment. */
	FPerihelionTransport HeldAt(const double Seconds)
	{
		FPerihelionTransport Transport;
		Transport.Seconds = Seconds;
		Transport.bIsPlaying = false;

		return Transport;
	}

	/** A fixture entry naming a fixture by its id. */
	FPerihelionFixture FixtureById(const int32 Id, const FPerihelionFixtureParameters& Parameters)
	{
		FPerihelionFixture Fixture;
		Fixture.Id = Id;
		Fixture.Parameters = Parameters;

		return Fixture;
	}

	/** Parameters that program only a dimmer level. */
	FPerihelionFixtureParameters Dimmed(const double Dimmer)
	{
		FPerihelionFixtureParameters Parameters;
		Parameters.Dimmer = Dimmer;

		return Parameters;
	}
}

BEGIN_DEFINE_SPEC(FDeskSpec, "Perihelion.Desk", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FDeskSpec)

void FDeskSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("transport"), [this]() {
		It(TEXT("opens 2.8 s in, playing at 128 BPM"), [this]() {
			const FDesk Desk;
			const FPerihelionStageState State = Desk.State();

			TestEqual(TEXT("Seconds"), State.Seconds, 2.8, Millisecond);
			TestTrue(TEXT("Playing"), State.bIsPlaying);
			TestEqual(TEXT("Tempo"), State.Tempo, 128.0, Millisecond);
		});

		It(TEXT("plays on by the real time times the rate and counts the beats"), [this]() {
			FDesk Desk;
			FPerihelionTransport Transport;
			Transport.Seconds = 10.0;
			Transport.Rate = 0.5;
			Desk.SetTransport(Transport);
			Desk.Advance(0.4);

			TestEqual(TEXT("Seconds"), Desk.Seconds(), 10.2, Millisecond);
			TestEqual(TEXT("Beat"), Desk.State().Beat, 21.76, Millisecond);
			TestEqual(TEXT("Tempo"), Desk.State().Tempo, 64.0, Millisecond);
		});

		It(TEXT("steps at most half a second when the game thread hitches"), [this]() {
			FDesk Desk;
			Desk.SetTransport(FPerihelionTransport{});
			Desk.Advance(3.0);

			TestEqual(TEXT("Seconds"), Desk.Seconds(), 3.3, Millisecond);
		});

		It(TEXT("loops after 90 s, and wraps a moment outside the timeline into it"), [this]() {
			FDesk Desk;
			FPerihelionTransport Transport;
			Transport.Seconds = 89.9;
			Desk.SetTransport(Transport);
			Desk.Advance(0.3);

			TestEqual(TEXT("Looped"), Desk.Seconds(), 0.2, Millisecond);

			Desk.SetTransport(HeldAt(-5.0));

			TestEqual(TEXT("Wrapped"), Desk.Seconds(), 85.0, Millisecond);
		});

		It(TEXT("holds a held transport where it stands"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(45.46));
			Desk.Advance(0.25);

			TestEqual(TEXT("Seconds"), Desk.Seconds(), 45.46, Millisecond);
			TestFalse(TEXT("Playing"), Desk.State().bIsPlaying);
		});

		It(TEXT("treats a negative rate as a halt"), [this]() {
			FDesk Desk;
			FPerihelionTransport Transport;
			Transport.Seconds = 20.0;
			Transport.Rate = -2.0;
			Desk.SetTransport(Transport);
			Desk.Advance(0.25);

			TestEqual(TEXT("Seconds"), Desk.Seconds(), 20.0, Millisecond);
			TestEqual(TEXT("Rate"), Desk.State().Rate, 0.0, Millisecond);
		});

		It(TEXT("jumps 1.25 s into the next act, from the last act to the first"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(20.0));
			Desk.NextAct({});

			TestEqual(TEXT("Next act"), Desk.Seconds(), 31.25, Millisecond);
			TestEqual(TEXT("Act"), Desk.Act(), 2);
			TestFalse(TEXT("Still held"), Desk.State().bIsPlaying);

			Desk.SetTransport(HeldAt(80.0));
			Desk.NextAct({});

			TestEqual(TEXT("First act"), Desk.Seconds(), 1.25, Millisecond);
		});
	});

	Describe(TEXT("show"), [this]() {
		It(TEXT("leaves every parameter to playback until the Director programs one"), [this]() {
			const FDesk Desk;

			TestFalse(TEXT("Act"), Desk.Programmer().Show.Act.IsSet());
			TestFalse(TEXT("Dimmer"), Desk.Programmer().Fixtures[0].Dimmer.IsSet());
			TestTrue(TEXT("Source"), Desk.State().ControlSource == EPerihelionControlSource::Playback);
		});

		It(TEXT("keeps what a later command leaves out, and clamps what it sets"), [this]() {
			FDesk Desk;
			FPerihelionShowParameters First;
			First.Act = 9;
			First.Master = 0.5;
			Desk.SetShow(First);
			FPerihelionShowParameters Second;
			Second.Master = 1.5;
			Desk.SetShow(Second);

			TestEqual(TEXT("Act"), Desk.Programmer().Show.Act.Get(-1), 5);
			TestEqual(TEXT("Master"), Desk.Programmer().Show.Master.Get(-1.0), 1.0, Millisecond);
			TestEqual(TEXT("Act played"), Desk.Act(), 5);
			TestTrue(TEXT("Show source"), Desk.State().ShowSource == EPerihelionControlSource::Programmer);
			TestTrue(TEXT("Fixtures source"), Desk.State().FixturesSource == EPerihelionControlSource::Playback);
		});

		It(TEXT("plays the act of the moment while no act is programmed"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(64.0));

			TestEqual(TEXT("Act"), Desk.Act(), 4);
			TestEqual(TEXT("Reported act"), Desk.State().Act, 4);
		});
	});

	Describe(TEXT("fixtures"), [this]() {
		It(TEXT("programs a fixture by its id, and only the parameters the command sets"), [this]() {
			FDesk Desk;
			FPerihelionFixtureParameters Parameters;
			Parameters.Pan = 30.0;
			Parameters.Color = FLinearColor(0.2f, 0.4f, 1.0f, 1.0f);
			Desk.SetFixtures({{FixtureById(7, Parameters)}});
			Desk.SetFixtures({{FixtureById(7, Dimmed(0.8))}});

			const FPerihelionFixtureParameters& Programmed = Desk.Programmer().Fixtures[7];

			TestEqual(TEXT("Pan"), Programmed.Pan.Get(0.0), 30.0, Millisecond);
			TestEqual(TEXT("Dimmer"), Programmed.Dimmer.Get(0.0), 0.8, Millisecond);
			TestTrue(TEXT("Color"), Programmed.Color.Get(FLinearColor::Black).Equals(FLinearColor(0.2f, 0.4f, 1.0f, 1.0f)));
			TestFalse(TEXT("Tilt"), Programmed.Tilt.IsSet());
			TestFalse(TEXT("Neighbour"), Desk.Programmer().Fixtures[8].Dimmer.IsSet());
			TestTrue(TEXT("Fixtures source"), Desk.State().FixturesSource == EPerihelionControlSource::Programmer);
		});

		It(TEXT("programs a fixture by its group and index, and a whole group without an index"), [this]() {
			FDesk Desk;
			FPerihelionFixture Rail;
			Rail.Group = EPerihelionFixtureGroup::Rails;
			Rail.Index = 3;
			Rail.Parameters = Dimmed(0.25);
			FPerihelionFixture Ladders;
			Ladders.Group = EPerihelionFixtureGroup::Ladders;
			Ladders.Parameters = Dimmed(1.0);
			Desk.SetFixtures({{Rail, Ladders}});

			TestEqual(TEXT("Rail fixture"), Desk.Programmer().Fixtures[123].Dimmer.Get(0.0), 0.25, Millisecond);
			TestEqual(TEXT("First ladder fixture"), Desk.Programmer().Fixtures[169].Dimmer.Get(0.0), 1.0, Millisecond);
			TestEqual(TEXT("Last ladder fixture"), Desk.Programmer().Fixtures[194].Dimmer.Get(0.0), 1.0, Millisecond);
			TestFalse(TEXT("Back row"), Desk.Programmer().Fixtures[195].Dimmer.IsSet());
		});

		It(TEXT("lets a later entry win and skips an entry that names no fixture"), [this]() {
			FDesk Desk;
			FPerihelionFixture Outside;
			Outside.Group = EPerihelionFixtureGroup::Apron;
			Outside.Index = 55;
			Outside.Parameters = Dimmed(1.0);
			Desk.SetFixtures({{FixtureById(0, Dimmed(0.1)), FixtureById(0, Dimmed(0.9)), FixtureById(384, Dimmed(1.0)), Outside}});

			TestEqual(TEXT("Later wins"), Desk.Programmer().Fixtures[0].Dimmer.Get(0.0), 0.9, Millisecond);
			TestFalse(TEXT("Not the next group's first"), Desk.Programmer().Fixtures[55].Dimmer.IsSet());
		});

		It(TEXT("clamps every parameter into its range"), [this]() {
			FDesk Desk;
			FPerihelionFixtureParameters Parameters;
			Parameters.Pan = 400.0;
			Parameters.Tilt = -200.0;
			Parameters.Dimmer = 1.5;
			Parameters.Color = FLinearColor(2.0f, -1.0f, 0.5f, 1.0f);
			Parameters.Zoom = 90.0;
			Parameters.Strobe = -3.0;
			Desk.SetFixtures({{FixtureById(1, Parameters)}});

			const FPerihelionFixtureParameters& Programmed = Desk.Programmer().Fixtures[1];

			TestEqual(TEXT("Pan"), Programmed.Pan.Get(0.0), 270.0, Millisecond);
			TestEqual(TEXT("Tilt"), Programmed.Tilt.Get(0.0), -135.0, Millisecond);
			TestEqual(TEXT("Dimmer"), Programmed.Dimmer.Get(0.0), 1.0, Millisecond);
			TestTrue(TEXT("Color"), Programmed.Color.Get(FLinearColor::Black).Equals(FLinearColor(1.0f, 0.0f, 0.5f, 1.0f)));
			TestEqual(TEXT("Zoom"), Programmed.Zoom.Get(0.0), 50.0, Millisecond);
			TestEqual(TEXT("Strobe"), Programmed.Strobe.Get(1.0), 0.0, Millisecond);
		});

		It(TEXT("lets a target and a pan and tilt replace each other"), [this]() {
			FDesk Desk;
			FPerihelionFixtureParameters Aimed;
			Aimed.Pan = 10.0;
			Aimed.Tilt = 20.0;
			FPerihelionFixtureParameters Targeted;
			Targeted.Target = FVector(0.0, 3.4, 0.65);
			Desk.SetFixtures({{FixtureById(2, Aimed), FixtureById(2, Targeted)}});

			TestTrue(TEXT("Target"), Desk.Programmer().Fixtures[2].Target.IsSet());
			TestFalse(TEXT("Pan cleared"), Desk.Programmer().Fixtures[2].Pan.IsSet());
			TestFalse(TEXT("Tilt cleared"), Desk.Programmer().Fixtures[2].Tilt.IsSet());

			Desk.SetFixtures({{FixtureById(2, Aimed)}});

			TestFalse(TEXT("Target cleared"), Desk.Programmer().Fixtures[2].Target.IsSet());
		});
	});

	Describe(TEXT("lasers"), [this]() {
		It(TEXT("programs a bank's pattern and dimmer and skips one out of range"), [this]() {
			FDesk Desk;
			FPerihelionLaser Laser;
			Laser.Bank = 1;
			Laser.Parameters.Pattern = EPerihelionLaserPattern::Sheet;
			Laser.Parameters.Dimmer = 2.0;
			FPerihelionLaser Outside;
			Outside.Bank = 3;
			Outside.Parameters.Dimmer = 1.0;
			Desk.SetLasers({{Laser, Outside}});

			TestTrue(TEXT("Pattern"), Desk.Programmer().Lasers[1].Pattern == EPerihelionLaserPattern::Sheet);
			TestEqual(TEXT("Dimmer"), Desk.Programmer().Lasers[1].Dimmer.Get(0.0), 1.0, Millisecond);
			TestFalse(TEXT("Other"), Desk.Programmer().Lasers[2].Dimmer.IsSet());
			TestTrue(TEXT("Lasers source"), Desk.State().LasersSource == EPerihelionControlSource::Programmer);
		});
	});

	Describe(TEXT("release"), [this]() {
		It(TEXT("clears what the programmer holds on the channels released, and on those only"), [this]() {
			FDesk Desk;
			FPerihelionShowParameters Show;
			Show.Master = 0.5;
			Desk.SetShow(Show);
			Desk.SetFixtures({{FixtureById(3, Dimmed(1.0))}});
			FPerihelionLaser Laser;
			Laser.Parameters.Dimmer = 1.0;
			Desk.SetLasers({{Laser}});
			Desk.Release({{EPerihelionChannel::Fixtures}});

			TestFalse(TEXT("Fixture cleared"), Desk.Programmer().Fixtures[3].Dimmer.IsSet());
			TestTrue(TEXT("Fixtures source"), Desk.State().FixturesSource == EPerihelionControlSource::Playback);
			TestTrue(TEXT("Laser kept"), Desk.Programmer().Lasers[0].Dimmer.IsSet());
			TestTrue(TEXT("Show kept"), Desk.Programmer().Show.Master.IsSet());
			TestTrue(TEXT("Control source"), Desk.State().ControlSource == EPerihelionControlSource::Programmer);
		});

		It(TEXT("releases every channel when it names none"), [this]() {
			FDesk Desk;
			FPerihelionShowParameters Show;
			Show.Act = 2;
			Desk.SetShow(Show);
			Desk.SetFixtures({{FixtureById(3, Dimmed(1.0))}});
			Desk.Release({});

			TestFalse(TEXT("Act cleared"), Desk.Programmer().Show.Act.IsSet());
			TestFalse(TEXT("Fixture cleared"), Desk.Programmer().Fixtures[3].Dimmer.IsSet());
			TestTrue(TEXT("Control source"), Desk.State().ControlSource == EPerihelionControlSource::Playback);
		});

		It(TEXT("keeps what the programmer holds however long the Director is silent"), [this]() {
			FDesk Desk;
			Desk.SetFixtures({{FixtureById(3, Dimmed(1.0))}});

			for (int32 Step = 0; Step < 7200; ++Step)
			{
				Desk.Advance(0.5);
			}

			TestTrue(TEXT("Held"), Desk.Programmer().Fixtures[3].Dimmer.IsSet());
		});
	});

	Describe(TEXT("view"), [this]() {
		It(TEXT("opens on the Floor view"), [this]() {
			const FDesk Desk;

			TestTrue(TEXT("View"), Desk.View().View == EPerihelionView::Floor);
			TestEqual(TEXT("Zoom"), Desk.View().Zoom, 1.0, Millisecond);
		});

		It(TEXT("clamps the watcher's tilt and zoom and keeps the view through a release"), [this]() {
			FDesk Desk;
			FPerihelionViewCommand View;
			View.View = EPerihelionView::Crane;
			View.Yaw = 400.0;
			View.Pitch = 90.0;
			View.Zoom = 0.5;
			Desk.SetView(View);
			Desk.Release({});

			TestTrue(TEXT("View"), Desk.State().View == EPerihelionView::Crane);
			TestEqual(TEXT("Yaw"), Desk.State().Yaw, 400.0, Millisecond);
			TestEqual(TEXT("Pitch"), Desk.State().Pitch, 70.0, Millisecond);
			TestEqual(TEXT("Zoom"), Desk.State().Zoom, 1.0, Millisecond);
		});
	});
}

#endif

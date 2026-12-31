#include "Misc/AutomationTest.h"

#include "Effects/DeviceHistory.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the effect devices fired, held without a desk: a small show of a flame
 * unit's and a smoke machine's shots, taken as it is played to, jumped to and held.
 */
BEGIN_DEFINE_SPEC(FDeviceHistorySpec, "Perihelion.DeviceHistory", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The place of the first flame unit in `EffectDevices::ShotsOf`'s order.
 */
static constexpr int32 Flame = Perihelion::JetCount;

/**
 * The place of the first smoke machine.
 */
static constexpr int32 Smoke = Perihelion::EffectDevices::FirstSmokeShot;

/**
 * What the devices' clock reads beyond the show's seconds while it plays from its start.
 */
static constexpr double ClockAhead = 100.0;

/**
 * The latest shot of a device at a moment of the show, seconds, of those it fires at some moments for a time, seconds.
 */
static Perihelion::FDeviceShot ShotAt(const TConstArrayView<double> Starts, const double Duration, const double Seconds)
{
	Perihelion::FDeviceShot Shot;

	for (const double Start : Starts)
	{
		if (Start <= Seconds)
		{
			Shot = {.bHasFired = true, .SinceFiredSeconds = Seconds - Start, .DurationSeconds = Duration};
		}
	}

	return Shot;
}

/**
 * The devices of the show at a moment, seconds: a flame unit that
 * fires three times, and a smoke machine whose bursts overlap.
 */
static Perihelion::FEffectDevicesState DevicesAt(const double Seconds)
{
	Perihelion::FEffectDevicesState Devices;
	Devices.FlameUnits[0].Shot = ShotAt({1.0, 4.0, 4.3}, 0.5, Seconds);
	Devices.SmokeMachines[0].Shot = ShotAt({2.0, 6.0}, 3.0, Seconds);

	return Devices;
}

/**
 * Takes the show's devices at a moment, seconds, and at a reading of their clock.
 */
static void Follow(Perihelion::FDeviceHistory& History, const double Seconds, const double Clock)
{
	History.Follow(DevicesAt(Seconds), {.Seconds = Seconds}, Perihelion::FDeviceSeconds(Clock), &DevicesAt);
}

/**
 * What the devices fired by a moment, seconds, for a show that jumped there.
 */
static Perihelion::FDeviceHistory JumpedTo(const double Seconds, const double Clock)
{
	Perihelion::FDeviceHistory History;
	History.Rebuild(DevicesAt(Seconds), {.Seconds = Seconds}, Perihelion::FDeviceSeconds(Clock), &DevicesAt);

	return History;
}

/**
 * Tests that one history has fired what another has.
 */
void TestSame(const FString& What, const Perihelion::FDeviceHistory& History, const Perihelion::FDeviceHistory& Other)
{
	for (const int32 Shot : {Flame, Smoke})
	{
		const Perihelion::FDeviceFirings& Record = History.FiringsOf(Shot);
		const Perihelion::FDeviceFirings& Expected = Other.FiringsOf(Shot);
		const FString Where = FString::Printf(TEXT("%s, shot %d: "), *What, Shot);
		TestNearlyEqual(Where + TEXT("the latest firing"), Record.LatestFiredAt.Value, Expected.LatestFiredAt.Value, 1e-6);
		TestNearlyEqual(Where + TEXT("the earlier shots' time, s"), Record.EarlierOnSeconds, Expected.EarlierOnSeconds, 1e-6);
		TestNearlyEqual(Where + TEXT("the firing before it"), Record.BeforeFiredAt.Value, Expected.BeforeFiredAt.Value, 1e-6);
		TestNearlyEqual(Where + TEXT("that one's time, s"), Record.BeforeOnSeconds, Expected.BeforeOnSeconds, 1e-6);
	}
}

END_DEFINE_SPEC(FDeviceHistorySpec)

void FDeviceHistorySpec::Define()
{
	using namespace Perihelion;

	It(TEXT("ages a shot on the devices' clock and counts its valve's time"), [this]() {
		FDeviceHistory History;
		Follow(History, 0.5, 100.5);
		TestFalse(TEXT("nothing fired before the first shot"), History.Shown(DevicesAt(0.5), FDeviceSeconds(100.5)).FlameUnits[0].Shot.bHasFired);
		Follow(History, 1.2, 101.2);

		// The clock runs on by two tenths and by two seconds from where the shot was taken.
		const FDeviceShot Burning = History.Shown(DevicesAt(1.2), FDeviceSeconds(101.4)).FlameUnits[0].Shot;
		TestNearlyEqual(TEXT("the shot's age, s"), Burning.SinceFiredSeconds, 0.4, 1e-9);
		TestNearlyEqual(TEXT("its valve's time so far, s"), History.FiringsOf(Flame).OnSecondsAt(Burning, FDeviceSeconds(101.4)), 0.4, 1e-9);
		TestNearlyEqual(TEXT("and in all, s"), History.FiringsOf(Flame).OnSecondsAt(Burning, FDeviceSeconds(103.2)), 0.5, 1e-9);
	});

	It(TEXT("counts the shots a jump passes over, each until the next one or for its time"), [this]() {
		const FDeviceHistory History = JumpedTo(8.0, 20.0);
		TestNearlyEqual(TEXT("the flame's latest firing"), History.FiringsOf(Flame).LatestFiredAt.Value, 16.3, 1e-5);
		TestNearlyEqual(TEXT("half a second of its first shot and three tenths of its second"), History.FiringsOf(Flame).EarlierOnSeconds, 0.8, 1e-5);
		const FSmokeMachineState Machine = History.Shown(DevicesAt(8.0), FDeviceSeconds(20.0)).SmokeMachines[0];
		TestNearlyEqual(TEXT("the smoke's latest burst's age, s"), Machine.Shot.SinceFiredSeconds, 2.0, 1e-5);
		TestTrue(TEXT("the burst before it is there"), Machine.Earlier.bHasFired);
		TestNearlyEqual(TEXT("its age, s"), Machine.Earlier.SinceFiredSeconds, 6.0, 1e-5);
		TestNearlyEqual(TEXT("its length, s"), Machine.Earlier.DurationSeconds, 3.0, 1e-5);
	});

	It(TEXT("has fired the same at a moment played to as at one jumped to"), [this]() {
		// Frames of a sixtieth, and of three seconds, one of which passes over a whole shot.
		for (const double Frame : {1.0 / 60.0, 3.0})
		{
			FDeviceHistory Played;

			for (int32 Step = 0; Step * Frame < 9.0; ++Step)
			{
				const double Seconds = Step * Frame;
				Follow(Played, Seconds, ClockAhead + Seconds);
				TestSame(FString::Printf(TEXT("at %.3f s in frames of %.3f s"), Seconds, Frame), Played, JumpedTo(Seconds, ClockAhead + Seconds));
			}

			// The show starts over, and its devices with it.
			Follow(Played, 1.5, ClockAhead + 10.5);
			TestSame(TEXT("into the next run"), Played, JumpedTo(1.5, ClockAhead + 10.5));
		}
	});

	It(TEXT("asks the show for no moment before a shot it has taken"), [this]() {
		FDeviceHistory History = JumpedTo(5.9, ClockAhead + 5.9);
		TArray<double> Asked;
		History.Follow(DevicesAt(6.1), {.Seconds = 6.1}, FDeviceSeconds(ClockAhead + 6.1), [&Asked](const double Seconds) {
			Asked.Add(Seconds);

			return DevicesAt(Seconds);
		});
		TestEqual(TEXT("moments asked for"), Asked.Num(), 1);
		TestNearlyEqual(TEXT("just before the new burst"), Asked.IsEmpty() ? 0.0 : Asked[0], 6.0, 1e-5);
	});

	It(TEXT("takes a shot the desk asks for by its age for one that burns on, not for one at every moment"), [this]() {
		for (const double Age : {0.0, 0.3})
		{
			int32 Asked = 0;

			/**
			 * The devices of a show in which the flame's shot is as old at every moment.
			 */
			const auto Holding = [Age, &Asked](const double Seconds) {
				// A search that does not end by itself ends here, so that the test fails and does not hang.
				++Asked;
				FEffectDevicesState Devices = DevicesAt(Seconds);
				Devices.FlameUnits[0].Shot = {.bHasFired = Asked < 1000, .SinceFiredSeconds = Age, .DurationSeconds = 0.5};

				return Devices;
			};

			FDeviceHistory History;
			History.Rebuild(Holding(60.0), {.Seconds = 60.0}, FDeviceSeconds(60.0), Holding);
			History.Follow(Holding(60.5), {.Seconds = 60.5}, FDeviceSeconds(60.5), Holding);
			const FString What = FString::Printf(TEXT("held at %.1f s: "), Age);
			TestTrue(What + FString::Printf(TEXT("%d moments asked for"), Asked), Asked < 10);
			TestNearlyEqual(What + TEXT("the latest firing"), History.FiringsOf(Flame).LatestFiredAt.Value, 60.0 - Age, 1e-6);
			TestEqual(What + TEXT("the earlier shots' time, s"), History.FiringsOf(Flame).EarlierOnSeconds, 0.0);
		}
	});

	It(TEXT("lets a shot burn on through a hold beside one fired in it, and is the show's own again once it runs"), [this]() {
		FDeviceHistory History = JumpedTo(2.5, 2.5);

		// Held for four seconds, then the desk fires the machine where the show stands.
		FEffectDevicesState Held = DevicesAt(2.5);
		TestNearlyEqual(TEXT("the burst's age in the hold, s"), History.Shown(Held, FDeviceSeconds(6.5)).SmokeMachines[0].Shot.SinceFiredSeconds, 4.5, 1e-5);
		Held.SmokeMachines[0].Shot = {.bHasFired = true, .SinceFiredSeconds = 0.0, .DurationSeconds = 1.0};
		History.Follow(Held, {.Seconds = 2.5}, FDeviceSeconds(6.5), &DevicesAt);

		const FSmokeMachineState Machine = History.Shown(Held, FDeviceSeconds(7.0)).SmokeMachines[0];
		TestNearlyEqual(TEXT("the desk's burst's age, s"), Machine.Shot.SinceFiredSeconds, 0.5, 1e-5);
		TestNearlyEqual(TEXT("the show's burst's age, s"), Machine.Earlier.SinceFiredSeconds, 5.0, 1e-5);
		TestNearlyEqual(TEXT("for as long as its valve stood open, s"), Machine.Earlier.DurationSeconds, 3.0, 1e-5);

		// Released, the show runs on by a frame.
		Follow(History, 2.52, 7.02);
		TestSame(TEXT("released"), History, JumpedTo(2.52, 7.02));
	});
}

#endif

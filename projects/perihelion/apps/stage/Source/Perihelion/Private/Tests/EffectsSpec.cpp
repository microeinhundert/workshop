#include "Misc/AutomationTest.h"
#include "Misc/ScopeExit.h"

#include "Components/PointLightComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "NiagaraComponent.h"

#include "EffectDevices.h"
#include "Effects/EffectsPart.h"
#include "PerihelionStage.h"
#include "PropsLayout.h"
#include "Score.h"
#include "Stage/Desk.h"
#include "Stage/Mirrors.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FEffectsSpec, "Perihelion.Effects", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage.
 */
APerihelionStage* Stage = nullptr;

/**
 * Hands a frame to every part, as the stage's tick does.
 */
void Show(const Perihelion::FShowFrame& Frame) const
{
	Stage->ShowParts(Frame);
}

/**
 * The stage's component of a class by its name.
 */
template <typename TComponent> TComponent* Piece(const FString& Name)
{
	TComponent* const Component = FindObjectFast<TComponent>(Stage, *Name);
	TestNotNull(*Name, Component);

	return Component;
}

/**
 * A frame of the score with one device state written over its devices, as a desk would send it.
 */
static Perihelion::FShowFrame FrameWith(const Perihelion::FEffectDevicesState& Devices)
{
	Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(20.0);
	Frame.Show.Effects.Devices = Devices;

	return Frame;
}

/**
 * A shot fired some seconds ago, its valve open for a duration.
 */
static Perihelion::FDeviceShot ShotOf(const double SinceFiredSeconds, const double DurationSeconds)
{
	return Perihelion::FDeviceShot{.bHasFired = true, .SinceFiredSeconds = SinceFiredSeconds, .DurationSeconds = DurationSeconds};
}

/**
 * Shows a flame a fiftieth of a second further up than the last, so each frame is brighter than the one before.
 */
void ShowRisingFlame(double& SinceFiredSeconds) const
{
	Perihelion::FEffectDevicesState Devices;
	Devices.FlameUnits[0] = Perihelion::FFlameUnitState{.bIsArmed = true, .Shot = ShotOf(SinceFiredSeconds, 0.55)};
	SinceFiredSeconds += 0.02;
	Show(FrameWith(Devices));
}

/**
 * Shows the frames at the start of a run in which the effects draw with the raised sample count, so that what follows
 * is judged by the flames alone. The test holds the engine's frame counter (`TGuardValue`), which this moves on.
 */
void ShowPastTheStart(double& SinceFiredSeconds) const
{
	const double Until = SinceFiredSeconds;

	for (int32 Drawn = 0; Drawn < 4; ++Drawn)
	{
		SinceFiredSeconds = Until;
		ShowRisingFlame(SinceFiredSeconds);
		++GFrameCounter;
	}
}

/**
 * The highest point a granule thrown straight up at a speed reaches against gravity
 * and a linear drag, metres, integrated in steps of a tenth of a millisecond.
 */
static double Apex(const double Speed, const double Drag)
{
	double Height = 0.0;
	double Velocity = Speed;
	constexpr double Step = 1.0e-4;

	while (Velocity > 0.0)
	{
		Velocity -= (9.81 + Drag * Velocity) * Step;
		Height += Velocity * Step;
	}

	return Height;
}

END_DEFINE_SPEC(FEffectsSpec)

void FEffectsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("A black body"), [this]() {
		It(TEXT("shines at 60 candela per square centimetre at platinum's freezing point, 2,042 K, the old definition of the candela"), [this]() {
			TestEqual(TEXT("luminance, cd/m²"), EffectDevices::BlackBodyLuminance(2042.0), 600000.0, 18000.0);
		});

		It(TEXT("gives a colour of one candela per square metre that reddens as it cools"), [this]() {
			for (const double Kelvin : {1300.0, 1650.0, 2200.0})
			{
				const FLinearColor Color = EffectDevices::BlackBodyColor(Kelvin);
				TestEqual(*FString::Printf(TEXT("luminance at %.0f K"), Kelvin), 0.2126 * Color.R + 0.7152 * Color.G + 0.0722 * Color.B, 1.0, 0.01);
			}

			const FLinearColor Cool = EffectDevices::BlackBodyColor(1300.0);
			const FLinearColor Hot = EffectDevices::BlackBodyColor(2200.0);
			TestTrue(TEXT("a cooler body is redder"), Cool.R / FMath::Max(Cool.G, 1e-6f) > Hot.R / FMath::Max(Hot.G, 1e-6f));
		});
	});

	Describe(TEXT("A flame unit"), [this]() {
		const auto Unit = [](const double SinceFiredSeconds, const double DurationSeconds, const bool bIsBigFlame = false) {
			return FFlameUnitState{.bIsArmed = true, .Shot = ShotOf(SinceFiredSeconds, DurationSeconds), .bIsBigFlame = bIsBigFlame};
		};

		It(TEXT("rises to its 4 m within .19 s of the valve opening, stands while it is open and dies within .45 s of its closing"), [this, Unit]() {
			TestEqual(TEXT("level as the valve opens"), EffectDevices::FlameAt(Unit(0.0, 0.55)).Level, 0.0, 0.01);
			TestEqual(TEXT("level at .19 s"), EffectDevices::FlameAt(Unit(0.19, 0.55)).Level, 1.0, 0.01);
			TestEqual(TEXT("height at .5 s, m"), EffectDevices::FlameAt(Unit(0.5, 0.55)).HeightMetres, 4.0, 0.01);
			TestTrue(TEXT("still dying .3 s after the valve closed"), EffectDevices::FlameAt(Unit(0.85, 0.55)).Level > 0.05);
			TestEqual(TEXT("level .45 s after the valve closed"), EffectDevices::FlameAt(Unit(1.0, 0.55)).Level, 0.0, 0.001);
		});

		It(TEXT("lifts off the burner as its valve closes: its foot climbs while its top hangs where it stood"), [this, Unit]() {
			TestEqual(TEXT("foot while the valve is open, m"), EffectDevices::FlameAt(Unit(0.5, 0.55)).FootMetres, 0.0);

			// Its last gas left as the valve closed: at 28.3 m/s, the mean of its
			// speeds, against a drag of 8 a second it is 3.2 m up .3 s later.
			const EffectDevices::FFlameBurn Dying = EffectDevices::FlameAt(Unit(0.85, 0.55));
			TestEqual(TEXT("foot .3 s after the valve closed, m"), Dying.FootMetres, 3.22, 0.05);
			TestEqual(TEXT("top, m"), Dying.HeightMetres, 4.0, 0.01);
		});

		It(TEXT("shines from the middle of the gas that burns: halfway up as it stands, in the ball as it dies"), [this, Unit]() {
			// The gas burns whole for a fifth of a second and is burnt out after .45 s: weighed by
			// what is left of it, its middle is 2.3 m up while the valve is open and 3.3 m .3 s after.
			TestEqual(TEXT("middle while it stands, m"), EffectDevices::FlameAt(Unit(0.5, 0.55)).MiddleMetres, 2.29, 0.05);
			TestEqual(TEXT("middle as it dies, m"), EffectDevices::FlameAt(Unit(0.85, 0.55)).MiddleMetres, 3.3, 0.05);
		});

		It(TEXT("stands 6 m with the big-flame valve open"), [this, Unit]() {
			TestEqual(TEXT("height, m"), EffectDevices::FlameAt(Unit(0.4, 0.55, true)).HeightMetres, 6.0, 0.01);
		});

		It(TEXT("burns at least .1 s however short the shot"), [this, Unit]() {
			TestTrue(TEXT("burning .09 s into a .02 s shot"), EffectDevices::FlameAt(Unit(0.09, 0.02)).Level > 0.4);
		});

		It(TEXT("throws nothing while disarmed or before it fired"), [this]() {
			TestEqual(TEXT("disarmed"), EffectDevices::FlameAt(FFlameUnitState{.bIsArmed = false, .Shot = ShotOf(0.3, 0.55)}).Level, 0.0);
			TestEqual(TEXT("never fired"), EffectDevices::FlameAt(FFlameUnitState{.bIsArmed = true}).LuminousFlux, 0.0);
		});

		It(TEXT("burns about 27 g of propane a second for its 4 m flame, so a 5 kg bottle fires the thousand short shots its maker counts"), [this]() {
			const double Grams = EffectDevices::FuelGramsPerSecond(EffectDevices::FlameUnit.HeightMetres);

			TestEqual(TEXT("propane, g/s"), Grams, 26.6, 1.0);
			TestTrue(FString::Printf(TEXT("shots of .2 s from a 5 kg bottle: %.0f"), 5000.0 / (0.2 * Grams)), 5000.0 / (0.2 * Grams) > 900.0);
			TestTrue(TEXT("the big flame burns more"), EffectDevices::FuelGramsPerSecond(EffectDevices::FlameUnit.BigFlameHeightMetres) > 2.5 * Grams);
		});

		It(TEXT("throws as light only what a quarter of its heat radiates at the soot's temperature: about 79,000 lm, the output of one and a half flagship heads"), [this, Unit]() {
			const EffectDevices::FFlameUnitPersonality& Personality = EffectDevices::FlameUnit;
			const double Kelvin = Personality.SootKelvin;
			const double Efficacy = UE_DOUBLE_PI * EffectDevices::BlackBodyLuminance(Kelvin) / (5.670374e-8 * FMath::Pow(Kelvin, 4.0));
			const double Heat = EffectDevices::FuelGramsPerSecond(Personality.HeightMetres) * 46.35e3;
			const double Flux = EffectDevices::FlameAt(Unit(0.4, 0.55)).LuminousFlux;

			TestEqual(TEXT("flux at full height, lm"), Flux, Personality.RadiantFraction * Heat * Efficacy, Personality.RadiantFraction * Heat * Efficacy * 0.01);
			TestTrue(FString::Printf(TEXT("flux %.0f lm, between 50,000 and 120,000"), Flux), Flux > 50000.0 && Flux < 120000.0);
			TestTrue(TEXT("it radiates less than the heat it releases"), Flux / Efficacy < Heat);
			TestTrue(TEXT("the big flame throws more"), EffectDevices::FlameAt(Unit(0.4, 0.55, true)).LuminousFlux > 2.5 * Flux);
		});

		It(TEXT("glows over its column as brightly as its light says: pi times its luminance times its surface is its flux"), [this, Unit]() {
			const EffectDevices::FFlameUnitPersonality& Personality = EffectDevices::FlameUnit;
			const double Luminance = EffectDevices::FlameEmissivity(Personality.HeightMetres) * EffectDevices::BlackBodyLuminance(Personality.SootKelvin);
			const double Surface = UE_DOUBLE_PI * Personality.DiameterMetres * Personality.HeightMetres;
			const double Flux = EffectDevices::FlameAt(Unit(0.4, 0.55)).LuminousFlux;

			TestEqual(TEXT("flux from the column's luminance, lm"), UE_DOUBLE_PI * Luminance * Surface, Flux, Flux * 0.01);
			TestTrue(FString::Printf(TEXT("its mean luminance %.0f nits is tens of times what the Floor View shows as a bright white (60 nits)"), Luminance), Luminance > 1000.0 && Luminance < 10000.0);
		});

		It(TEXT("sends its gas up so that it flies the flame's height, against the air's drag, in the time it burns"), [this]() {
			for (const double Height : {4.0, 6.0})
			{
				// The gas's flight, integrated in steps of a tenth of a millisecond.
				constexpr double Step = 1.0e-4;
				double Speed = EffectDevices::FlameSpeedFor(Height);
				double Climbed = 0.0;

				for (int32 Taken = 0; Taken < 4500; ++Taken)
				{
					Climbed += Speed * Step;
					Speed -= EffectDevices::FlameUnit.Drag * Speed * Step;
				}

				TestEqual(*FString::Printf(TEXT("height reached by the gas of a %.0f m flame as it burns out, m"), Height), Climbed, Height, 0.02);
			}
		});

		It(TEXT("has its first gas most of the way up as the flame finishes rising, .19 s after the valve opened"), [this]() {
			const double Climbed = EffectDevices::TravelAgainstDrag(EffectDevices::FlameSpeedFor(4.0), EffectDevices::FlameUnit.Drag, 0.19);

			TestTrue(FString::Printf(TEXT("the first gas %.2f m up, of 4"), Climbed), Climbed > 0.7 * 4.0);
		});
	});

	Describe(TEXT("A spark machine"), [this]() {
		It(TEXT("throws its granules exactly as high as its height against the air's drag"), [this]() {
			for (const double Height : {2.0, 3.5, 5.0})
			{
				TestEqual(*FString::Printf(TEXT("apex for %.1f m, m"), Height), Apex(EffectDevices::LaunchSpeedFor(Height), EffectDevices::SparkMachine.Drag), Height, 0.02);
			}
		});

		It(TEXT("feeds a 200 g bag in 10 minutes at its highest throw and in 20 at its lowest, scaled by its density"), [this]() {
			const double FullRate = 200.0 / 600.0 / EffectDevices::GranuleGrams();
			TestEqual(TEXT("granules a second at 5 m"), EffectDevices::GranuleRate(FSparkMachineState{.HeightMetres = 5.0, .Density = 1.0}), FullRate, FullRate * 0.001);
			TestEqual(TEXT("granules a second at 2 m"), EffectDevices::GranuleRate(FSparkMachineState{.HeightMetres = 2.0, .Density = 1.0}), FullRate / 2.0, FullRate * 0.001);
			TestEqual(TEXT("granules a second at 5 m, half density"), EffectDevices::GranuleRate(FSparkMachineState{.HeightMetres = 5.0, .Density = 0.5}), FullRate / 2.0, FullRate * 0.001);
		});

		It(TEXT("keeps its height within the granules' reach"), [this]() {
			TestEqual(TEXT("granules a second asked for 9 m"), EffectDevices::GranuleRate(FSparkMachineState{.HeightMetres = 9.0}), EffectDevices::GranuleRate(FSparkMachineState{.HeightMetres = 5.0}));
		});

		It(TEXT("burns each granule at one temperature nearly to the end of its flight, then quenches it"), [this]() {
			for (const double Share : {0.0, 0.3, 0.6, 0.85})
			{
				TestEqual(*FString::Printf(TEXT("its temperature %.0f %% into its life, K"), Share * 100.0), EffectDevices::GranuleKelvin(Share), 2500.0, 1.0);
			}

			TestTrue(TEXT("quenched as it goes out"), EffectDevices::GranuleKelvin(1.0) < 1400.0);
		});

		It(TEXT("throws granules a few tenths of a millimetre to a millimetre across, whose size the air slows as fast as they are flown"), [this]() {
			const double Diameter = EffectDevices::GranuleDiameterMetres();
			// A ball of titanium in air at 8 m/s: its drag over its momentum,
			// 3/4 Cd ρ U / (ρ_metal d) with a drag coefficient of 0.65.
			const double Slowing = 0.75 * 0.65 * 1.2 * 8.0 / (4510.0 * Diameter);

			TestTrue(FString::Printf(TEXT("a granule %.2f mm across"), Diameter * 1000.0), Diameter > 3.0e-4 && Diameter < 1.0e-3);
			TestEqual(TEXT("how fast the air slows it, per s"), EffectDevices::SparkMachine.Drag, Slowing, Slowing * 0.25);
			TestEqual(TEXT("its mass, mg"), EffectDevices::GranuleGrams() * 1000.0, 4510.0 * UE_DOUBLE_PI / 6.0 * FMath::Cube(Diameter) * 1.0e6, 0.001);
		});

		It(TEXT("holds some hundreds of burning granules in the air at once, as the maker's film shows"), [this]() {
			const double Airborne = EffectDevices::GranuleRate(FSparkMachineState{.HeightMetres = 5.0}) * 0.9;

			TestTrue(FString::Printf(TEXT("%.0f granules in the air"), Airborne), Airborne > 300.0 && Airborne < 1200.0);
		});

		It(TEXT("lights what stands near with the few thousand lumens its burning granules radiate, less than their heat could give"), [this]() {
			const double Flux = EffectDevices::FountainFlux(FSparkMachineState{.HeightMetres = 5.0});
			// A black body at 2,500 K gives 8 lm a watt; a third of a gram a second burns 40 % of its 19.7 kJ/g.
			const double AllItsHeat = 200.0 / 600.0 * 0.4 * 19.7e3 * 8.0;

			TestTrue(FString::Printf(TEXT("flux %.0f lm"), Flux), Flux > 2000.0 && Flux < 0.6 * AllItsHeat);
			TestTrue(TEXT("too little for the limit on flicker to count beside the flames"), Flux < 0.1 * EffectDevices::FlameAt(FFlameUnitState{.bIsArmed = true, .Shot = ShotOf(0.4, 0.55)}).LuminousFlux);
			TestEqual(TEXT("half the feed, half the light"), EffectDevices::FountainFlux(FSparkMachineState{.HeightMetres = 5.0, .Density = 0.5}), Flux / 2.0, Flux * 0.001);
		});
	});

	Describe(TEXT("A spark fountain's light"), [this]() {
		It(TEXT("fills as granules join the air, holds once the first burn out and fades as the last do"), [this]() {
			const auto Firing = [](const double SinceFiredSeconds, const double DurationSeconds) {
				return FSparkMachineState{.bIsArmed = true, .Shot = ShotOf(SinceFiredSeconds, DurationSeconds), .HeightMetres = 5.0};
			};
			const double Full = EffectDevices::FountainFlux(Firing(0.0, 10.0));

			TestEqual(TEXT("as the valve opens, lm"), EffectDevices::FountainFluxAt(Firing(0.0, 10.0)), 0.0, 1.0);
			TestTrue(TEXT("a quarter of a second in, filling"), EffectDevices::FountainFluxAt(Firing(0.25, 10.0)) > 0.1 * Full && EffectDevices::FountainFluxAt(Firing(0.25, 10.0)) < 0.5 * Full);
			TestEqual(TEXT("once full, lm"), EffectDevices::FountainFluxAt(Firing(5.0, 10.0)), Full, Full * 0.01);
			TestTrue(TEXT("as the first granules of a short shot burn out, fading"), EffectDevices::FountainFluxAt(Firing(1.2, 0.5)) < 0.9 * EffectDevices::FountainFluxAt(Firing(0.5, 0.5)));
			TestEqual(TEXT("once the last granule is out, lm"), EffectDevices::FountainFluxAt(Firing(0.5 + EffectDevices::SparkMachine.GlowSeconds, 0.5)), 0.0, 1.0);
			TestEqual(TEXT("never fired, lm"), EffectDevices::FountainFluxAt(FSparkMachineState{.bIsArmed = true}), 0.0);
		});

		It(TEXT("stands where the burning granules are: over the nozzle as they leave, up at the top of their flight once the valve has closed"), [this]() {
			const auto MiddleAt = [](const double SinceFiredSeconds) {
				return EffectDevices::FountainMiddleAt(FSparkMachineState{.bIsArmed = true, .Shot = ShotOf(SinceFiredSeconds, 0.5), .HeightMetres = 5.0});
			};

			// A granule at the mean launch speed, 15 m/s, is 1.3 m up after .1 s,
			// 4.1 m after .5 s and 4.5 m after .7 s, against its drag and gravity.
			TestTrue(*FString::Printf(TEXT("a tenth of a second in, %.2f m"), MiddleAt(0.1)), MiddleAt(0.1) > 0.4 && MiddleAt(0.1) < 1.0);
			TestTrue(*FString::Printf(TEXT("half a second after the valve closed, %.2f m"), MiddleAt(1.0)), MiddleAt(1.0) > 3.8 && MiddleAt(1.0) < 4.8);
			TestEqual(TEXT("with no granule in the air, m"), MiddleAt(0.0), 0.0);
		});
	});

	Describe(TEXT("The built-in show's devices"), [this]() {
		It(TEXT("fires every flame unit for .55 s and every spark machine at 5 m at a flame burst, with the jets disarmed"), [this]() {
			// The phrase at 7.5 s opens with a burst in act 0.
			const FEffectDevicesState Devices = Score::FrameAt(7.8).Show.Effects.Devices;

			for (const FFlameUnitState& Unit : Devices.FlameUnits)
			{
				TestTrue(TEXT("a flame unit is armed"), Unit.bIsArmed && Unit.Shot.bHasFired);
				TestEqual(TEXT("its shot's age, s"), Unit.Shot.SinceFiredSeconds, 0.3, 1e-6);
				TestEqual(TEXT("its valve, s"), Unit.Shot.DurationSeconds, 0.55);
			}

			for (const FSparkMachineState& Machine : Devices.SparkMachines)
			{
				TestTrue(TEXT("a spark machine is armed"), Machine.bIsArmed && Machine.Shot.bHasFired);
				TestEqual(TEXT("its height, m"), Machine.HeightMetres, 5.0);
			}

			for (const FCo2JetState& Jet : Devices.Co2Jets)
			{
				TestFalse(TEXT("a jet is disarmed"), Jet.bIsArmed);
			}
		});

		It(TEXT("blasts every jet for 2 s in act 4 and only the two nearest the centre in act 5"), [this]() {
			const FEffectDevicesState Act4 = Score::FrameAt(60.5).Show.Effects.Devices;
			const FEffectDevicesState Act5 = Score::FrameAt(75.5).Show.Effects.Devices;

			for (int32 Jet = 0; Jet < JetCount; ++Jet)
			{
				TestTrue(*FString::Printf(TEXT("jet %d in act 4"), Jet), Act4.Co2Jets[Jet].bIsArmed && Act4.Co2Jets[Jet].Shot.bHasFired);
				TestEqual(*FString::Printf(TEXT("jet %d's shot's age, s"), Jet), Act4.Co2Jets[Jet].Shot.SinceFiredSeconds, 0.5, 1e-6);
				TestEqual(*FString::Printf(TEXT("jet %d's valve, s"), Jet), Act4.Co2Jets[Jet].Shot.DurationSeconds, 2.0);
				TestEqual(*FString::Printf(TEXT("jet %d in act 5"), Jet), Act5.Co2Jets[Jet].bIsArmed, Jet % 3 == 0);
			}
		});

		It(TEXT("keeps a device's last shot once its cue ends, so its fog hangs and its granules fall on"), [this]() {
			const FEffectDevicesState AfterBlast = Score::FrameAt(65.0).Show.Effects.Devices;
			const FEffectDevicesState AfterBlastInAct5 = Score::FrameAt(80.0).Show.Effects.Devices;
			const FEffectDevicesState AfterBurst = Score::FrameAt(9.5).Show.Effects.Devices;

			TestFalse(TEXT("the jet is disarmed after its blast"), AfterBlast.Co2Jets[1].bIsArmed);
			TestTrue(TEXT("its shot is kept"), AfterBlast.Co2Jets[1].Shot.bHasFired);
			TestEqual(TEXT("and ages on, 5 s after it fired"), AfterBlast.Co2Jets[1].Shot.SinceFiredSeconds, 5.0, 0.01);
			TestFalse(TEXT("a jet the last act leaves out never fired"), AfterBlastInAct5.Co2Jets[1].Shot.bHasFired);
			TestTrue(TEXT("the centre jet's fog hangs in the last act"), AfterBlastInAct5.Co2Jets[0].Shot.bHasFired);
			TestEqual(TEXT("the spark machine's last shot ages on, 2 s after the burst"), AfterBurst.SparkMachines[0].Shot.SinceFiredSeconds, 2.0, 1e-6);
			TestFalse(TEXT("the spark machine is disarmed after its cue"), AfterBurst.SparkMachines[0].bIsArmed);
		});

		It(TEXT("lays the bed of smoke as the build begins, throws the columns as the drop lands, and asks no machine for more than it can give"), [this]() {
			const FEffectDevicesState Build = Score::FrameAt(31.0).Show.Effects.Devices;
			const FEffectDevicesState Drop = Score::FrameAt(46.0).Show.Effects.Devices;
			const FEffectDevicesState Finale = Score::FrameAt(70.0).Show.Effects.Devices;
			const TConstArrayView<SmokeMachines::FMachine> Machines = PropsLayout::SmokeMachines();

			for (int32 Place = 0; Place < SmokeMachineCount && Place < Machines.Num(); ++Place)
			{
				const bool bIsColumn = Place < SmokeColumnCount;
				const SmokeMachines::FPersonality& Personality = SmokeMachines::PersonalityOf(Machines[Place].Kind);
				const FDeviceShot& Shot = Finale.SmokeMachines[Place].Shot;
				TestFalse(*FString::Printf(TEXT("machine %d before the build"), Place), Score::FrameAt(29.9).Show.Effects.Devices.SmokeMachines[Place].Shot.bHasFired);
				TestEqual(*FString::Printf(TEXT("machine %d in the build"), Place), Build.SmokeMachines[Place].Shot.bHasFired && Build.SmokeMachines[Place].bIsArmed, !bIsColumn);
				TestEqual(*FString::Printf(TEXT("machine %d at the drop"), Place), Drop.SmokeMachines[Place].bIsArmed && Drop.SmokeMachines[Place].Shot.SinceFiredSeconds < 2.0, bIsColumn);
				TestTrue(*FString::Printf(TEXT("machine %d's burst is kept once its cue ends"), Place), Shot.bHasFired && !Finale.SmokeMachines[Place].bIsArmed);
				TestTrue(*FString::Printf(TEXT("machine %d's burst, %.0f s"), Place, Shot.DurationSeconds), Shot.DurationSeconds >= 5.0 && Shot.DurationSeconds <= Personality.LongestBurstSeconds);
				TestTrue(*FString::Printf(TEXT("machine %d is back to heat before the show plays it again"), Place), Score::LoopSeconds - Shot.DurationSeconds > Personality.RecoverySeconds);
			}
		});

		It(TEXT("fire as the desk holds their cues"), [this]() {
			// At 20 s the score fires nothing; the desk fires the flames at 19.8 s for a second.
			FPerihelionShowParameters Held;
			Held.Effects.Flames.StartSeconds = 19.8;
			Held.Effects.Flames.DurationSeconds = 1.0;
			FShowState State = Score::FrameAt(20.0).Show;
			TestFalse(TEXT("the score fires no flame at 20 s"), State.Effects.Devices.FlameUnits[0].Shot.bHasFired);

			Mirrors::LayOver(Held, FColorPresets(), 1.0, State);

			for (const FFlameUnitState& Unit : State.Effects.Devices.FlameUnits)
			{
				TestTrue(TEXT("a flame unit burns as the desk fired it"), Unit.bIsArmed && Unit.Shot.bHasFired);
				TestEqual(TEXT("its shot's age, s"), Unit.Shot.SinceFiredSeconds, 0.2, 1e-6);
			}
		});

		It(TEXT("fire by a clock held past the show's end as at its end"), [this]() {
			FPerihelionShowParameters Held;
			Held.Clock.Seconds = 900.0;
			Held.Effects.Flames.StartSeconds = 89.5;
			Held.Effects.Flames.DurationSeconds = 1.0;
			FShowState State = Score::StateAt(20.0);
			Mirrors::LayOver(Held, FColorPresets(), 1.0, State);

			TestTrue(TEXT("the flames burn"), State.Effects.Flames.bIsRunning);
			TestEqual(TEXT("for how long by the show's last step, s"), State.Effects.Flames.Elapsed, 0.5 - 1.0 / 44.0, 1e-9);
		});

		/**
		 * The effects at 20 s, where the score fires none, with every one of them held to start at a moment.
		 */
		const auto StartedAt = [](const double StartSeconds, const TOptional<uint8> JetMask = {}) {
			FPerihelionShowParameters Held;
			Held.Effects.Flames.StartSeconds = StartSeconds;
			Held.Effects.Sparks.StartSeconds = StartSeconds;
			Held.Effects.Jets.StartSeconds = StartSeconds;
			Held.Effects.JetMask = JetMask;
			Held.Effects.SmokeColumns.StartSeconds = StartSeconds;
			Held.Effects.SmokeBed.StartSeconds = StartSeconds;
			Held.Effects.Confetti.StartSeconds = StartSeconds;
			FShowState State = Score::StateAt(20.0);
			Mirrors::LayOver(Held, FColorPresets(), 1.0, State);

			return State.Effects;
		};

		It(TEXT("fire from a start alone, wherever the show stands, for as long as in the score"), [this, StartedAt]() {
			const FEffectsState Effects = StartedAt(19.8);

			TestEqual(TEXT("the flames, s"), Effects.Flames.DurationSeconds, 1.9);
			TestEqual(TEXT("the sparks, s"), Effects.Sparks.DurationSeconds, 1.51);
			TestEqual(TEXT("the jets, s"), Effects.Jets.DurationSeconds, 4.4);
			TestEqual(TEXT("the columns of smoke, s"), Effects.SmokeColumns.DurationSeconds, 8.0);
			TestEqual(TEXT("the bed of smoke, s"), Effects.SmokeBed.DurationSeconds, 12.0);
			TestEqual(TEXT("the confetti, s"), Effects.Confetti.DurationSeconds, 1.0);
			TestEqual(TEXT("all six jets blast"), static_cast<int32>(Effects.JetMask), 0b111111);
			TestEqual(TEXT("the fireballs are at their height"), Effects.FlameLevel, 1.0, 1e-9);

			for (const FDeviceShot* const Shot : EffectDevices::ShotsOf(Effects.Devices))
			{
				TestTrue(TEXT("a device fired"), Shot->bHasFired);
				TestEqual(TEXT("its shot's age, s"), Shot->SinceFiredSeconds, 0.2, 1e-6);
			}

			TestTrue(TEXT("the confetti cannons fired"), Effects.Devices.Confetti.bIsArmed && Effects.Devices.Confetti.Shot.bHasFired);
		});

		It(TEXT("fire nothing before the start they are held to"), [this, StartedAt]() {
			const FEffectsState Effects = StartedAt(20.5);

			for (const FDeviceShot* const Shot : EffectDevices::ShotsOf(Effects.Devices))
			{
				TestFalse(TEXT("a device fired"), Shot->bHasFired);
			}

			TestFalse(TEXT("the confetti cannons fired"), Effects.Devices.Confetti.Shot.bHasFired);
			TestEqual(TEXT("the fireballs' brightness"), Effects.FlameLevel, 0.0);
		});

		It(TEXT("blast the jets the desk picks, where it picks them"), [this, StartedAt]() {
			const FEffectsState Effects = StartedAt(19.8, 0b000001);

			for (int32 Jet = 0; Jet < JetCount; ++Jet)
			{
				TestEqual(*FString::Printf(TEXT("jet %d fired"), Jet), Effects.Devices.Co2Jets[Jet].Shot.bHasFired, Jet == 0);
			}
		});
	});

	Describe(TEXT("The devices' clock"), [this]() {
		/**
		 * The score fires the flames at 7.5 s; at 7.6 s they are rising.
		 */
		const auto HeldAt = [](FDesk& Desk, const double Seconds, const bool bIsPlaying) {
			FPerihelionTransport Transport;
			Transport.Seconds = Seconds;
			Transport.bIsPlaying = bIsPlaying;
			Desk.SetTransport(Transport);
		};

		const auto FlameShot = [](const FDesk& Desk) {
			return Desk.Frame().Show.Effects.Devices.FlameUnits[0].Shot;
		};

		const auto Run = [](FDesk& Desk, const int32 Frames) {
			for (int32 Frame = 0; Frame < Frames; ++Frame)
			{
				Desk.Advance(1.0 / 60.0);
			}
		};

		It(TEXT("burns a flame fired before a desk's hold on through it, with a new frame each moment, until every device is out"), [this, HeldAt, FlameShot, Run]() {
			FDesk Desk;
			HeldAt(Desk, 7.6, false);
			const FDeviceShot Before = FlameShot(Desk);
			if (!TestTrue(TEXT("the flames fired before 7.6 s"), Before.bHasFired && Before.SinceFiredSeconds >= 0.0))
			{
				return;
			}

			TestTrue(TEXT("a device shows at 7.6 s"), EffectDevices::IsAnyShowing(Desk.Frame().Show.Effects.Devices));

			int32 Unchanged = 0;
			for (int32 Frame = 0; Frame < 30; ++Frame)
			{
				const uint64 Revision = Desk.Revision();
				Desk.Advance(1.0 / 60.0);
				Unchanged += Desk.Revision() == Revision ? 1 : 0;
			}

			TestNearlyEqual(TEXT("the flame's age ran on with the world's time, s"), FlameShot(Desk).SinceFiredSeconds - Before.SinceFiredSeconds, 0.5, 1e-9);
			TestEqual(TEXT("frames of the hold the desk showed nothing new in"), Unchanged, 0);
			TestEqual(TEXT("the transport held"), Desk.Seconds(), 7.6);

			Run(Desk, 20 * 60);
			TestFalse(TEXT("a device still shows 20 s into the hold"), EffectDevices::IsAnyShowing(Desk.Frame().Show.Effects.Devices));
		});

		It(TEXT("stands a fired flame still under a capture's hold, however long the world runs"), [this, HeldAt, FlameShot, Run]() {
			FDesk Desk;
			HeldAt(Desk, 7.6, false);
			Desk.Freeze();
			const double Before = FlameShot(Desk).SinceFiredSeconds;

			Run(Desk, 60);
			TestEqual(TEXT("the flame's age, s"), FlameShot(Desk).SinceFiredSeconds, Before);
		});

		It(TEXT("fires what the desk cues in its hold from that moment, while the shots it fired before burn on"), [this, HeldAt, FlameShot, Run]() {
			// At 20 s the score fires nothing; the desk, holding there,
			// fires the flames and a quarter of a second later the sparks.
			FDesk Desk;
			HeldAt(Desk, 20.0, false);
			FPerihelionShowParameters Show;
			Show.Effects.Flames.StartSeconds = 20.0;
			Show.Effects.Flames.DurationSeconds = 1.0;
			Desk.SetShow(Show);
			Run(Desk, 15);

			Show.Effects.Sparks.StartSeconds = 20.0;
			Show.Effects.Sparks.DurationSeconds = 0.5;
			Desk.SetShow(Show);
			Run(Desk, 15);

			TestNearlyEqual(TEXT("the flames' age, s"), FlameShot(Desk).SinceFiredSeconds, 0.5, 1e-9);
			TestNearlyEqual(TEXT("the sparks' age, s"), Desk.Frame().Show.Effects.Devices.SparkMachines[0].Shot.SinceFiredSeconds, 0.25, 1e-9);
		});

		It(TEXT("lets the smoke of a machine's last burst hang on where the desk fires it again"), [this, HeldAt, Run]() {
			// The desk, holding at 20 s, throws the columns for five
			// seconds, and four seconds after they stop once more.
			FDesk Desk;
			HeldAt(Desk, 20.0, false);
			FPerihelionShowParameters Show;
			Show.Effects.SmokeColumns.StartSeconds = 20.0;
			Show.Effects.SmokeColumns.DurationSeconds = 5.0;
			Desk.SetShow(Show);
			Run(Desk, 9 * 60);
			TestFalse(TEXT("there was no burst before the first"), Desk.Frame().Show.Effects.Devices.SmokeMachines[0].Earlier.bHasFired);

			Show.Effects.SmokeColumns.DurationSeconds = 6.0;
			Desk.SetShow(Show);
			Run(Desk, 60);

			const FSmokeMachineState Machine = Desk.Frame().Show.Effects.Devices.SmokeMachines[0];
			TestNearlyEqual(TEXT("the second burst's age, s"), Machine.Shot.SinceFiredSeconds, 1.0, 1e-6);
			TestTrue(TEXT("the first is still there"), Machine.Earlier.bHasFired);
			TestNearlyEqual(TEXT("ten seconds old"), Machine.Earlier.SinceFiredSeconds, 10.0, 1e-6);
			TestNearlyEqual(TEXT("and five long"), Machine.Earlier.DurationSeconds, 5.0, 1e-6);
			TestFalse(TEXT("a machine the desk left alone has thrown nothing"), Desk.Frame().Show.Effects.Devices.SmokeMachines[SmokeColumnCount].Shot.bHasFired);
		});

		It(TEXT("keeps what the confetti cannons threw through the show's start over, until they fire again, and forgets it at a jump"), [this, HeldAt, Run]() {
			/**
			 * The cannons as the stage is shown them.
			 */
			const auto Cannons = [](const FDesk& Desk) {
				return Desk.Frame().Show.Effects.Devices.Confetti;
			};
			FDesk Desk;
			HeldAt(Desk, 44.5, true);
			TestFalse(TEXT("before the drop nothing has flown"), Cannons(Desk).Shot.bHasFired);
			Run(Desk, 60);
			TestTrue(TEXT("half a second into it the cannons have fired"), Cannons(Desk).Shot.bHasFired);
			TestNearlyEqual(TEXT("then, s"), Cannons(Desk).Shot.SinceFiredSeconds, 0.5, 0.02);
			TestEqual(TEXT("the programme's count"), Cannons(Desk).Pieces, 500000);

			// The show starts over 45 s after the shot; into the next run the pieces still lie or fly.
			Run(Desk, 47 * 60);
			TestTrue(TEXT("into the next run of the show"), Desk.Seconds() < 12.0);
			TestTrue(TEXT("the shot is still there"), Cannons(Desk).Shot.bHasFired);
			TestNearlyEqual(TEXT("as old as it is, s"), Cannons(Desk).Shot.SinceFiredSeconds, 47.5, 0.05);
			TestFalse(TEXT("and none before it"), Cannons(Desk).Earlier.bHasFired);

			// Its second shot, 90 s after the first.
			Run(Desk, 44 * 60);
			TestNearlyEqual(TEXT("the second shot's age, s"), Cannons(Desk).Shot.SinceFiredSeconds, 1.5, 0.1);
			TestTrue(TEXT("the first one's pieces lie until these come down"), Cannons(Desk).Earlier.bHasFired);
			TestNearlyEqual(TEXT("the first one's age, s"), Cannons(Desk).Earlier.SinceFiredSeconds, 91.5, 0.1);

			// Held where it stands, the pieces fall on; at another
			// moment the hall is as that moment of a first show has it.
			HeldAt(Desk, Desk.Seconds(), false);
			Run(Desk, 2 * 60);
			TestNearlyEqual(TEXT("two seconds on in a hold, s"), Cannons(Desk).Shot.SinceFiredSeconds, 3.5, 0.1);
			TestTrue(TEXT("a hold changes nothing that lies"), Cannons(Desk).Earlier.bHasFired);
			HeldAt(Desk, 10.0, false);
			TestFalse(TEXT("swept at a jump"), Cannons(Desk).Shot.bHasFired || Cannons(Desk).Earlier.bHasFired);
			HeldAt(Desk, 80.0, false);
			TestNearlyEqual(TEXT("and there again where the moment has it, s"), Cannons(Desk).Shot.SinceFiredSeconds, 35.0, 1e-6);
		});

		It(TEXT("throws as much confetti as the desk's cue says, when it says"), [this, HeldAt, Run]() {
			FDesk Desk;
			HeldAt(Desk, 20.0, false);
			FPerihelionShowParameters Show;
			Show.Effects.Confetti.StartSeconds = 20.0;
			Show.Effects.ConfettiPieces = 120000;
			Desk.SetShow(Show);
			Run(Desk, 60);

			const FConfettiState Cannons = Desk.Frame().Show.Effects.Devices.Confetti;
			TestTrue(TEXT("they fired"), Cannons.Shot.bHasFired);
			TestNearlyEqual(TEXT("a second ago"), Cannons.Shot.SinceFiredSeconds, 1.0, 1e-6);
			TestEqual(TEXT("as many pieces"), Cannons.Pieces, 120000);
		});

		It(TEXT("records each device's firings since the show's start, the same for a captured moment whatever route led there"), [this, HeldAt, Run]() {
			// Straight to 7.6 s; played from 5 s, jumped to 7.6 s and held 2 s; and by way of 30 s, held a second.
			FDesk Straight;
			HeldAt(Straight, 7.6, false);

			FDesk Played;
			HeldAt(Played, 5.0, true);
			Run(Played, 90);
			HeldAt(Played, 7.6, false);
			Run(Played, 120);

			FDesk Detoured;
			HeldAt(Detoured, 30.0, false);
			HeldAt(Detoured, 7.6, false);
			Run(Detoured, 60);

			// The flames fired at 0 s and at 7.5 s: by 7.6 s their valves stood
			// open for the first shot and a tenth of a second of the second.
			const FDeviceShot First = Score::FrameAt(7.4).Show.Effects.Devices.FlameUnits[0].Shot;
			const FShowFrame Shown = Straight.Frame();
			const int32 FirstUnit = JetCount;
			TestTrue(TEXT("the flames fired before 7.5 s"), First.bHasFired);
			TestNearlyEqual(TEXT("the first flame unit's valve time since the show's start, s"), Straight.DeviceFirings().FiringsOf(FirstUnit).OnSecondsAt(Shown.Show.Effects.Devices.FlameUnits[0].Shot, Shown.DeviceSeconds), First.DurationSeconds + 0.1, 1e-9);

			for (FDesk* const Desk : {&Straight, &Played, &Detoured})
			{
				Desk->Freeze();
			}

			for (int32 Shot = 0; Shot < EffectDevices::ShotCount; ++Shot)
			{
				for (const FDesk* const Other : {&Played, &Detoured})
				{
					const FDeviceFirings& Record = Other->DeviceFirings().FiringsOf(Shot);
					const FDeviceFirings& Expected = Straight.DeviceFirings().FiringsOf(Shot);
					TestEqual(FString::Printf(TEXT("shot %d's latest firing, on the devices' clock"), Shot), Record.LatestFiredAt.Value, Expected.LatestFiredAt.Value);
					TestEqual(FString::Printf(TEXT("shot %d's earlier valve time, s"), Shot), Record.EarlierOnSeconds, Expected.EarlierOnSeconds);
				}
			}
		});

		It(TEXT("burns a shot the desk asks for by its age on from there, through the show's play, a pause and its start over"), [this, FlameShot, HeldAt, Run]() {
			FDesk Desk;
			HeldAt(Desk, 88.0, true);
			Run(Desk, 6);
			FPerihelionShowParameters Show;
			Show.Effects.Flames.bIsRunning = true;
			Show.Effects.Flames.Elapsed = 0.1;
			Show.Effects.Flames.DurationSeconds = 4.0;
			Desk.SetShow(Show);
			// The flames show what the desk's last step asked for, and two frames hold a step at least.
			Run(Desk, 2);
			TestNearlyEqual(TEXT("its age two frames after it was asked for, s"), FlameShot(Desk).SinceFiredSeconds, 0.1 + 2.0 / 60.0, 1e-6);
			Run(Desk, 28);
			TestNearlyEqual(TEXT("half a second on, s"), FlameShot(Desk).SinceFiredSeconds, 0.6, 1e-6);

			// A command to a show that ran on asks for the shot again, and one to a show that stands does not.
			Desk.SetTransport({.bIsPlaying = false});
			Run(Desk, 2);
			TestNearlyEqual(TEXT("asked for again by the pause, s"), FlameShot(Desk).SinceFiredSeconds, 0.1 + 2.0 / 60.0, 1e-6);
			Run(Desk, 28);
			Desk.SetTransport({.bIsPlaying = true});
			Run(Desk, 30);
			TestNearlyEqual(TEXT("through the pause and on, s"), FlameShot(Desk).SinceFiredSeconds, 1.1, 1e-6);

			Run(Desk, 90);
			TestTrue(TEXT("the show started over"), Desk.Seconds() < 10.0);
			TestNearlyEqual(TEXT("through the start over, s"), FlameShot(Desk).SinceFiredSeconds, 2.6, 1e-6);
		});

		It(TEXT("records the firings while the show plays, as a jump to the moment has them"), [this, HeldAt, Run]() {
			// From before the flames' second shot to after it, with no command on the way.
			FDesk Played;
			HeldAt(Played, 5.0, true);
			Run(Played, 180);
			FDesk Jumped;
			HeldAt(Jumped, Played.Seconds(), false);
			TestTrue(TEXT("a shot fired on the way"), Score::FrameAt(Played.Seconds()).Show.Effects.Devices.FlameUnits[0].Shot.SinceFiredSeconds < 1.0);

			for (int32 Shot = 0; Shot < EffectDevices::ShotCount; ++Shot)
			{
				const FDeviceFirings& Record = Played.DeviceFirings().FiringsOf(Shot);
				const FDeviceFirings& Expected = Jumped.DeviceFirings().FiringsOf(Shot);
				TestNearlyEqual(FString::Printf(TEXT("shot %d's latest firing, on the devices' clock"), Shot), Record.LatestFiredAt.Value, Expected.LatestFiredAt.Value, 1e-6);
				TestNearlyEqual(FString::Printf(TEXT("shot %d's earlier valve time, s"), Shot), Record.EarlierOnSeconds, Expected.EarlierOnSeconds, 1e-6);
			}
		});

		It(TEXT("ages a shot with the show while it plays, at the show's rate, as the score fired it"), [this, FlameShot, Run]() {
			FDesk Desk;
			FPerihelionTransport Transport;
			Transport.Seconds = 7.55;
			Transport.bIsPlaying = true;
			Transport.Rate = 0.5;
			Desk.SetTransport(Transport);
			Run(Desk, 15);

			const double Scored = Score::FrameAt(Desk.Seconds()).Show.Effects.Devices.FlameUnits[0].Shot.SinceFiredSeconds;
			TestNearlyEqual(TEXT("the flame's age against the score's at the moment, s"), FlameShot(Desk).SinceFiredSeconds, Scored, 1e-9);
		});
	});

	Describe(TEXT("The devices on the stage"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("EffectsSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			Stage = World->SpawnActor<APerihelionStage>();
		});

		AfterEach([this]() {
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		It(TEXT("stand at their outlets: each jet's fog on its nozzle, each flame and fountain on its unit"), [this]() {
			const TArray<FVector> Nozzles = PropsLayout::Co2Nozzles();
			const TArray<FVector> Units = PropsLayout::PyroJets();

			for (int32 Jet = 0; Jet < Nozzles.Num(); ++Jet)
			{
				if (const UNiagaraComponent* const Fog = Piece<UNiagaraComponent>(FString::Printf(TEXT("Co2Jet%d"), Jet)))
				{
					TestTrue(*FString::Printf(TEXT("jet %d's outlet, cm"), Jet), Fog->GetRelativeLocation().Equals(StageSpace::Position(Nozzles[Jet] + FVector(0.0, 0.341, 0.0)), 0.1));
				}
			}

			for (int32 Unit = 0; Unit < Units.Num(); ++Unit)
			{
				const FVector Outlet = StageSpace::Position(Units[Unit] + FVector(0.0, 0.21, 0.0));
				const UNiagaraComponent* const Flame = Piece<UNiagaraComponent>(FString::Printf(TEXT("FlameUnit%d"), Unit));
				const UNiagaraComponent* const Fountain = Piece<UNiagaraComponent>(FString::Printf(TEXT("SparkMachine%d"), Unit));

				if (Flame && Fountain)
				{
					TestTrue(*FString::Printf(TEXT("flame %d's outlet, cm"), Unit), Flame->GetRelativeLocation().Equals(Outlet, 0.1));
					TestTrue(*FString::Printf(TEXT("fountain %d's outlet, cm"), Unit), Fountain->GetRelativeLocation().Equals(Outlet, 0.1));
				}
			}
		});

		It(TEXT("light the stage from each flame's middle with the flame's own flux, and go dark and hidden once it is out"), [this]() {
			FEffectDevicesState Devices;

			for (FFlameUnitState& Unit : Devices.FlameUnits)
			{
				Unit = FFlameUnitState{.bIsArmed = true, .Shot = ShotOf(0.3, 0.55)};
			}

			Show(FrameWith(Devices));
			const EffectDevices::FFlameBurn Burn = EffectDevices::FlameAt(Devices.FlameUnits[0]);
			const TArray<FVector> Units = PropsLayout::PyroJets();

			for (int32 Unit = 0; Unit < Units.Num(); ++Unit)
			{
				const UPointLightComponent* const Light = Piece<UPointLightComponent>(FString::Printf(TEXT("FlameLight%d"), Unit));
				const UNiagaraComponent* const Flame = Piece<UNiagaraComponent>(FString::Printf(TEXT("FlameUnit%d"), Unit));

				if (!Light || !Flame)
				{
					return;
				}

				TestTrue(TEXT("a burning flame's light shines"), Light->IsVisible());
				TestEqual(TEXT("its flux, lm"), static_cast<double>(Light->Intensity), Burn.LuminousFlux, Burn.LuminousFlux * 1e-4);
				TestEqual(TEXT("its height, the flame's middle, cm"), Light->GetRelativeLocation().Z, StageSpace::Position(Units[Unit] + FVector(0.0, 0.21 + Burn.MiddleMetres, 0.0)).Z, 0.5);
				TestTrue(TEXT("the flame is drawn"), Flame->IsVisible());
				TestEqual(TEXT("the flame is held at its shot's age, s"), Flame->GetDesiredAge(), 0.3f, 1e-4f);
			}

			for (FFlameUnitState& Unit : Devices.FlameUnits)
			{
				Unit.Shot = ShotOf(10.0, 0.55);
			}

			Show(FrameWith(Devices));

			for (int32 Unit = 0; Unit < Units.Num(); ++Unit)
			{
				TestFalse(TEXT("a spent flame's light is hidden"), FindObjectFast<UPointLightComponent>(Stage, *FString::Printf(TEXT("FlameLight%d"), Unit))->IsVisible());
				TestFalse(TEXT("a spent flame is hidden"), FindObjectFast<UNiagaraComponent>(Stage, *FString::Printf(TEXT("FlameUnit%d"), Unit))->IsVisible());
			}
		});

		It(TEXT("carry a dying flame's light up with its ball"), [this]() {
			FEffectDevicesState Devices;
			Devices.FlameUnits[0] = FFlameUnitState{.bIsArmed = true, .Shot = ShotOf(0.85, 0.55)};
			Show(FrameWith(Devices));

			if (const UPointLightComponent* const Light = Piece<UPointLightComponent>(TEXT("FlameLight0")))
			{
				const double Burner = StageSpace::Position(PropsLayout::PyroJets()[0] + FVector(0.0, 0.21, 0.0)).Z;
				const double Over = (Light->GetRelativeLocation().Z - Burner) / StageSpace::CentimetresPerMetre;
				TestTrue(*FString::Printf(TEXT("the light %.2f m over the burner, in the ball"), Over), Over > 3.0 && Over < 3.6);
			}
		});

		It(TEXT("take their glow in the haze with them: two frames after a flame is out the fog holds less than a hundredth of it, and a steady flame's fog settles as the engine's does"), [this]() {
			const IConsoleVariable* const Weight = IConsoleManager::Get().FindConsoleVariable(TEXT("r.VolumetricFog.HistoryWeight"));

			if (!TestNotNull(TEXT("the fog's history weight"), Weight))
			{
				return;
			}

			// The fog keeps of its last frame what the weight says and takes the rest from this one's light,
			// as `VolumetricFog.usf` blends them. A shot of .55 s at 30 frames a second, dark by 1 s.
			const float Settled = Weight->GetFloat();
			double Held = 0.0;
			double Brightest = 0.0;

			for (int32 Frame = 0; Frame <= 32; ++Frame)
			{
				FEffectDevicesState Devices;

				for (FFlameUnitState& Unit : Devices.FlameUnits)
				{
					Unit = FFlameUnitState{.bIsArmed = true, .Shot = ShotOf(Frame / 30.0, 0.55)};
				}

				Show(FrameWith(Devices));
				const UPointLightComponent* const Light = Piece<UPointLightComponent>(TEXT("FlameLight0"));
				Held = FMath::Lerp(Light && Light->IsVisible() ? static_cast<double>(Light->Intensity) : 0.0, Held, static_cast<double>(Weight->GetFloat()));
				Brightest = FMath::Max(Brightest, Held);

				if (Frame == 14)
				{
					TestEqual(TEXT("the weight while the flame stands"), Weight->GetFloat(), Settled);
				}
			}

			TestTrue(TEXT("the fog glowed"), Brightest > 50000.0);
			TestTrue(*FString::Printf(TEXT("held two frames after the flame is out: %.2f %% of its brightest"), 100.0 * Held / Brightest), Held < 0.01 * Brightest);

			Show(FrameWith(FEffectDevicesState()));
			Show(FrameWith(FEffectDevicesState()));
			TestEqual(TEXT("the weight once all is dark"), Weight->GetFloat(), Settled);
		});

		It(TEXT("give the fog its history back on every way out of a burst, and leave a weight set for the run alone"), [this]() {
			IConsoleVariable* const Weight = IConsoleManager::Get().FindConsoleVariable(TEXT("r.VolumetricFog.HistoryWeight"));
			IConsoleVariable* const Follows = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.Effects.FogFollows"));
			UActorComponent* const Part = Stage->FindComponentByClass<UPerihelionEffectsPart>();

			if (!TestNotNull(TEXT("the fog's history weight"), Weight) || !TestNotNull(TEXT("the stage's setting"), Follows) || !TestNotNull(TEXT("the effects' part"), Part))
			{
				return;
			}

			TestTrue(TEXT("no earlier world has left the history dropped"), Weight->GetFloat() > 0.5f);

			// From a weight of its own, so each way out is judged by itself.
			constexpr float Found = 0.8f;
			Weight->Set(Found, ECVF_SetByProjectSetting);
			double Since = 0.02;
			const auto Rise = [this, &Since]() {
				ShowRisingFlame(Since);
			};

			Rise();
			TestEqual(TEXT("the weight as a flame rises"), Weight->GetFloat(), 0.0f);

			Follows->Set(false, ECVF_SetByConsole);
			Rise();
			TestEqual(TEXT("the weight once the stage's setting is off"), Weight->GetFloat(), Found);
			Follows->Set(true, ECVF_SetByConsole);

			Rise();
			TestEqual(TEXT("dropped again"), Weight->GetFloat(), 0.0f);
			const TGuardValue<uint64> Frame(GFrameCounter, GFrameCounter + 2);
			Part->TickComponent(0.0f, LEVELTICK_PauseTick, nullptr);
			TestEqual(TEXT("the weight in a world that stands still"), Weight->GetFloat(), Found);

			Rise();
			TestEqual(TEXT("dropped once more"), Weight->GetFloat(), 0.0f);
			Part->DestroyComponent();
			TestEqual(TEXT("the weight once the part is gone"), Weight->GetFloat(), Found);

			Weight->Unset(ECVF_SetByProjectSetting);
		});

		It(TEXT("leave the fog's weight to a capture that sets it, and say as an error where a line of the settings keeps the glow"), [this]() {
			IConsoleVariable* const Weight = IConsoleManager::Get().FindConsoleVariable(TEXT("r.VolumetricFog.HistoryWeight"));

			if (!TestNotNull(TEXT("the fog's history weight"), Weight))
			{
				return;
			}

			// A capture's `--set` is this switch, and the engine applies its line
			// at this priority (`UE::ConfigUtilities::ApplyCVarSettingsFromIni`).
			const FString CommandLine = FCommandLine::Get();
			FCommandLine::Set(*(CommandLine + TEXT(" -ini:Engine:[ConsoleVariables]:r.VolumetricFog.HistoryWeight=0.5")));
			Weight->Set(0.5f, ECVF_SetBySystemSettingsIni);
			double Since = 0.02;
			ShowRisingFlame(Since);
			ShowRisingFlame(Since);
			TestEqual(TEXT("the weight a capture set, as a flame rises"), Weight->GetFloat(), 0.5f);
			FCommandLine::Set(*CommandLine);

			// The same line in a settings file, which nobody chose for
			// this run: said once, however many frames it holds for.
			AddExpectedErrorPlain(TEXT("A flame's glow stays in the haze after the flame"), EAutomationExpectedErrorFlags::Contains, 1);
			ShowRisingFlame(Since);
			ShowRisingFlame(Since);
			Weight->Unset(ECVF_SetBySystemSettingsIni);
		});

		It(TEXT("light the haze with four samples a cell while its history is dropped, and give the count back on every way out"), [this]() {
			const IConsoleVariable* const Samples = IConsoleManager::Get().FindConsoleVariable(TEXT("r.MegaLights.Volume.NumSamplesPerVoxel"));
			IConsoleVariable* const Follows = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.Effects.FogFollows"));
			UActorComponent* const Part = Stage->FindComponentByClass<UPerihelionEffectsPart>();

			if (!TestNotNull(TEXT("the haze's samples a cell"), Samples) || !TestNotNull(TEXT("the stage's setting"), Follows) || !TestNotNull(TEXT("the effects' part"), Part))
			{
				return;
			}

			TestEqual(TEXT("the engine's own count, which no earlier world has left raised"), Samples->GetInt(), 2);
			const TGuardValue<uint64> Frame(GFrameCounter, GFrameCounter);
			double Since = 0.02;
			ShowPastTheStart(Since);

			ShowRisingFlame(Since);
			TestEqual(TEXT("the count as a flame rises"), Samples->GetInt(), 4);

			// The flame's light holds between two frames of the same age.
			Since -= 0.02;
			ShowRisingFlame(Since);
			TestEqual(TEXT("the count while the light holds"), Samples->GetInt(), 2);

			ShowRisingFlame(Since);
			TestEqual(TEXT("raised again"), Samples->GetInt(), 4);
			Follows->Set(false, ECVF_SetByConsole);
			ShowRisingFlame(Since);
			TestEqual(TEXT("the count once the stage's setting is off"), Samples->GetInt(), 2);
			Follows->Set(true, ECVF_SetByConsole);

			ShowRisingFlame(Since);
			TestEqual(TEXT("raised once more"), Samples->GetInt(), 4);
			GFrameCounter += 2;
			Part->TickComponent(0.0f, LEVELTICK_PauseTick, nullptr);
			TestEqual(TEXT("the count in a world that stands still"), Samples->GetInt(), 2);

			ShowRisingFlame(Since);
			TestEqual(TEXT("and raised a last time"), Samples->GetInt(), 4);
			Part->DestroyComponent();
			TestEqual(TEXT("the count once the part is gone"), Samples->GetInt(), 2);
		});

		It(TEXT("leave the haze's samples to a capture that sets them, and at the engine's count where the capture keeps the history"), [this]() {
			IConsoleVariable* const Weight = IConsoleManager::Get().FindConsoleVariable(TEXT("r.VolumetricFog.HistoryWeight"));
			IConsoleVariable* const Samples = IConsoleManager::Get().FindConsoleVariable(TEXT("r.MegaLights.Volume.NumSamplesPerVoxel"));

			if (!TestNotNull(TEXT("the fog's history weight"), Weight) || !TestNotNull(TEXT("the haze's samples a cell"), Samples))
			{
				return;
			}

			const TGuardValue<uint64> Frame(GFrameCounter, GFrameCounter);
			double Since = 0.02;
			ShowPastTheStart(Since);
			ShowRisingFlame(Since);
			TestEqual(TEXT("the count with nothing set"), Samples->GetInt(), 4);

			// The engine applies a capture's `--set` at this priority.
			Samples->Set(2, ECVF_SetBySystemSettingsIni);
			ShowRisingFlame(Since);
			ShowRisingFlame(Since);
			TestEqual(TEXT("the count a capture set, as a flame rises"), Samples->GetInt(), 2);
			TestEqual(TEXT("the history, dropped all the same"), Weight->GetFloat(), 0.0f);
			Samples->Unset(ECVF_SetBySystemSettingsIni);

			Show(FrameWith(FEffectDevicesState()));
			Show(FrameWith(FEffectDevicesState()));
			const FString CommandLine = FCommandLine::Get();
			FCommandLine::Set(*(CommandLine + TEXT(" -ini:Engine:[ConsoleVariables]:r.VolumetricFog.HistoryWeight=0.5")));
			Weight->Set(0.5f, ECVF_SetBySystemSettingsIni);
			ShowRisingFlame(Since);
			TestEqual(TEXT("the count where a capture keeps the history"), Samples->GetInt(), 2);
			Weight->Unset(ECVF_SetBySystemSettingsIni);
			FCommandLine::Set(*CommandLine);
		});

		It(TEXT("draw with four samples a cell in the first frames in which a head shines, and only there, so no burst waits for the engine to make their pipelines"), [this]() {
			const IConsoleVariable* const Samples = IConsoleManager::Get().FindConsoleVariable(TEXT("r.MegaLights.Volume.NumSamplesPerVoxel"));

			if (!TestNotNull(TEXT("the haze's samples a cell"), Samples))
			{
				return;
			}

			const TGuardValue<uint64> Frame(GFrameCounter, GFrameCounter);
			const FShowFrame Lit = FrameWith(FEffectDevicesState());
			FShowFrame Dark = Lit;

			for (FFixtureState& State : Dark.Fixtures)
			{
				State.Dimmer = 0.0;
			}

			Show(Dark);
			TestEqual(TEXT("the count in a dark hall, where the engine lights no haze"), Samples->GetInt(), 2);

			for (int32 Drawn = 0; Drawn < 3; ++Drawn)
			{
				Show(Lit);
				TestEqual(*FString::Printf(TEXT("the count in lit frame %d"), Drawn + 1), Samples->GetInt(), 4);
				++GFrameCounter;
			}

			Show(Lit);
			TestEqual(TEXT("the count from then on"), Samples->GetInt(), 2);
			++GFrameCounter;
			Show(Dark);
			++GFrameCounter;
			Show(Lit);
			TestEqual(TEXT("the count as the heads come back"), Samples->GetInt(), 2);
		});

		It(TEXT("find no line in the project's settings that sets the fog's weight above them, which would keep a flame's glow in the haze"), [this]() {
			TArray<FString> Files;
			IFileManager::Get().FindFilesRecursive(Files, *FPaths::ProjectConfigDir(), TEXT("*.ini"), true, false);
			TestTrue(TEXT("the project has settings"), Files.Num() > 0);

			for (const FString& File : Files)
			{
				TArray<FString> Lines;
				FFileHelper::LoadFileToStringArray(Lines, *File);
				FString Section;

				for (const FString& Line : Lines)
				{
					const FString Said = Line.TrimStart();

					if (Said.StartsWith(TEXT("[")))
					{
						Section = Said;
					}

					// The renderer's own settings are applied at the effects'
					// priority, so a weight there is the one they give back.
					if (!Said.StartsWith(TEXT(";")) && Said.Contains(TEXT("r.VolumetricFog.HistoryWeight")) && !Section.StartsWith(TEXT("[/Script/Engine.RendererSettings]")))
					{
						AddError(FString::Printf(TEXT("%s sets it in %s: %s. Set it in [/Script/Engine.RendererSettings] or not at all."), *FPaths::GetCleanFilename(File), *Section, *Said));
					}
				}
			}
		});

		It(TEXT("carry each fountain's light up with its granules"), [this]() {
			FEffectDevicesState Devices;
			const auto LightHeightAt = [this, &Devices](const double SinceFiredSeconds) {
				Devices.SparkMachines[0] = FSparkMachineState{.bIsArmed = true, .Shot = ShotOf(SinceFiredSeconds, 0.5), .HeightMetres = 5.0};
				Show(FrameWith(Devices));
				const UPointLightComponent* const Light = Piece<UPointLightComponent>(TEXT("SparkLight0"));

				return Light ? Light->GetRelativeLocation().Z / StageSpace::CentimetresPerMetre : 0.0;
			};
			const double Rising = LightHeightAt(0.1);
			const double Risen = LightHeightAt(1.0);

			TestTrue(*FString::Printf(TEXT("the light climbs from %.2f to %.2f m"), Rising, Risen), Risen - Rising > 2.8);
		});

		It(TEXT("step by the frame, however short or long it is, not in the engine's thirtieths of a second"), [this]() {
			for (const TCHAR* const Name : {TEXT("Co2Jet0"), TEXT("FlameUnit0"), TEXT("SparkMachine0")})
			{
				if (const UNiagaraComponent* const Device = Piece<UNiagaraComponent>(Name))
				{
					TestTrue(*FString::Printf(TEXT("%s follows its shot's age"), Name), Device->GetAgeUpdateMode() == ENiagaraAgeUpdateMode::DesiredAge);
					TestFalse(*FString::Printf(TEXT("%s waits for a whole step"), Name), Device->GetLockDesiredAgeDeltaTimeToSeekDelta());
					TestTrue(*FString::Printf(TEXT("%s takes a whole shot in one step (%.0f s)"), Name, Device->GetSeekDelta()), Device->GetSeekDelta() > 90.0f);
				}
			}
		});

		It(TEXT("hold each jet's puffs and each fountain at its shot's age, whether played or held"), [this]() {
			IConsoleVariable* const Marched = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.Effects.JetMarched"));

			if (!TestNotNull(TEXT("the setting that draws the jets as puffs"), Marched))
			{
				return;
			}

			Marched->Set(false, ECVF_SetByConsole);
			ON_SCOPE_EXIT
			{
				Marched->Unset(ECVF_SetByConsole);
			};
			FEffectDevicesState Devices;
			Devices.Co2Jets[2] = FCo2JetState{.bIsArmed = true, .Shot = ShotOf(1.25, 2.0)};
			Devices.SparkMachines[7] = FSparkMachineState{.bIsArmed = true, .Shot = ShotOf(0.75, 0.5), .HeightMetres = 4.0};
			Show(FrameWith(Devices));

			const UNiagaraComponent* const Fog = Piece<UNiagaraComponent>(TEXT("Co2Jet2"));
			const UNiagaraComponent* const Fountain = Piece<UNiagaraComponent>(TEXT("SparkMachine7"));
			const UNiagaraComponent* const Idle = Piece<UNiagaraComponent>(TEXT("Co2Jet3"));

			if (Fog && Fountain && Idle)
			{
				TestTrue(TEXT("the fired jet's fog is drawn"), Fog->IsVisible());
				TestEqual(TEXT("its age, s"), Fog->GetDesiredAge(), 1.25f, 1e-4f);
				TestTrue(TEXT("the fired fountain is drawn"), Fountain->IsVisible());
				TestEqual(TEXT("its age, s"), Fountain->GetDesiredAge(), 0.75f, 1e-4f);
				TestFalse(TEXT("a jet that never fired is hidden"), Idle->IsVisible());
			}
		});
	});
}

#endif

#include "Effects/EffectsPart.h"

#include "Bench/PartTiming.h"
#include "Components/PointLightComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/World.h"
#include "Materials/MaterialParameterCollectionInstance.h"
#include "NiagaraComponent.h"
#include "NiagaraSystem.h"
#include "UObject/UObjectIterator.h"

#include "EffectDevices.h"
#include "PlumeBlock.h"
#include "PropsLayout.h"
#include "StageAssets.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/** A flame's light as a source: a capsule as wide as the column, metres, glowing at the soot's temperature. */
	constexpr double FlameLightRadius = 0.4;

	/** A fountain's light: a ball in the middle of its spray, metres over the outlet, as wide as the spray. */
	constexpr double SparkLightHeight = 1.8;
	constexpr double SparkLightRadius = 0.7;
	constexpr float SparkLightKelvin = 1900.0f;

	/** How far the effects' lights reach, metres: a flame lights the whole hall faintly, a fountain the front of it. */
	constexpr double FlameLightReach = 60.0;
	constexpr double SparkLightReach = 25.0;

	TAutoConsoleVariable<bool> EffectsShown(TEXT("Perihelion.Effects.Shown"), true, TEXT("Whether the effect devices draw and light at all, to measure what they cost: 0 hides them as the solo View does."));

	TAutoConsoleVariable<float> JudgingLumens(TEXT("Perihelion.Effects.JudgingLumens"), 0.0f,
		TEXT("The output of two spots, lumens, that light the apron from the front of house and from behind for judging the effects under real fixture output (a flagship head gives about 50,000); 0 leaves them off."));

	/**
	 * Off by default: in one alternated run at 7.8 s, the ten shadowed flames cost 11.5 to 15.5 ms more a frame than unshadowed ones (Lumen's scene lighting 6.9 to 8 ms, MegaLights 4.2 to 7.5 ms) at
	 * the front row, floor and crane Views, on top of the 3.6 to 6.2 ms the effects cost unshadowed.
	 */
	TAutoConsoleVariable<bool> FlameShadows(TEXT("Perihelion.Effects.FlameShadows"), false, TEXT("Whether the flames' lights cast shadows: the trusses, the heads and the players throw them across the deck and the haze."));

	/** A held stage shows no new frame, so a change to the settings above shows the last frame again with them. */
	const FAutoConsoleVariableSink EffectsSettingsSink(FConsoleCommandDelegate::CreateLambda([]() {
		static bool bIsShownSetting = true;
		static float JudgingSetting = 0.0f;
		static bool bShadowSetting = false;

		if (bIsShownSetting != EffectsShown.GetValueOnGameThread() || JudgingSetting != JudgingLumens.GetValueOnGameThread() || bShadowSetting != FlameShadows.GetValueOnGameThread())
		{
			bIsShownSetting = EffectsShown.GetValueOnGameThread();
			JudgingSetting = JudgingLumens.GetValueOnGameThread();
			bShadowSetting = FlameShadows.GetValueOnGameThread();
			UPerihelionEffectsPart::ShowSettings();
		}
	}));

	UNiagaraSystem* LoadSystem(const TCHAR* Name)
	{
		return LoadObject<UNiagaraSystem>(nullptr, *StageAssets::ObjectPath(EffectDevices::SystemPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
	}
}

UNiagaraComponent& UPerihelionEffectsPart::NewDevice(const FString& Name, UNiagaraSystem* const System, const FVector& Outlet, const int32 Seed)
{
	UNiagaraComponent& Device = NewPiece<UNiagaraComponent>(*Name, *this);
	// The piece is registered already, where `SetAutoActivate` leaves the flag as it was and only warns, so the flag is cleared directly: a device runs only while its show fires it.
	Device.bAutoActivate = false;
	Device.SetRelativeLocation(StageSpace::Position(Outlet));
	Device.SetAsset(System);
	// The system ticks on to the shot's age however far it jumps, and shows nothing until it is there. A lightweight emitter's particles are a closed function of its age, so a held moment draws
	// the same particles in every run. Only a solo system follows its desired age: a batched one ticks on the world's time whatever its mode (`UNiagaraComponent::TickComponent`), and
	// `DesiredAgeNoSeek` would restart a jump of more than five seek steps at one step, drawing a held moment at whatever age the first frames left.
	Device.SetForceSolo(true);
	Device.SetAgeUpdateMode(ENiagaraAgeUpdateMode::DesiredAge);
	Device.SetCanRenderWhileSeeking(false);
	Device.SetRandomSeedOffset(Seed);
	Device.SetVisibility(false);

	return Device;
}

UPointLightComponent& UPerihelionEffectsPart::NewLight(const FString& Name, const FVector& Where, const double RadiusMetres, const double ReachMetres)
{
	UPointLightComponent& Light = NewPiece<UPointLightComponent>(*Name, *this);
	Light.SetRelativeLocation(StageSpace::Position(Where));
	Light.SetIntensityUnits(ELightUnits::Lumens);
	Light.bUseInverseSquaredFalloff = true;
	Light.bUseTemperature = true;
	Light.SourceRadius = static_cast<float>(RadiusMetres * StageSpace::CentimetresPerMetre);
	Light.AttenuationRadius = static_cast<float>(ReachMetres * StageSpace::CentimetresPerMetre);
	Light.bAllowMegaLights = true;
	Light.bAffectTranslucentLighting = false;
	Light.SetVisibility(false);
	Light.MarkRenderStateDirty();

	return Light;
}

void UPerihelionEffectsPart::Build()
{
	Co2Jets.Reset();
	FlameUnits.Reset();
	SparkMachines.Reset();
	FlameLights.Reset();
	SparkLights.Reset();
	JudgingLights.Reset();
	DrawnJets = {};
	DrawnFlames = {};
	DrawnSparks = {};

	UNiagaraSystem* const Co2System = LoadSystem(EffectDevices::Co2JetSystem);
	UNiagaraSystem* const FlameSystem = LoadSystem(EffectDevices::FlameUnitSystem);
	UNiagaraSystem* const SparkSystem = LoadSystem(EffectDevices::SparkFountainSystem);
	const TArray<FVector> Nozzles = PropsLayout::Co2Nozzles();
	const TArray<FVector> Units = PropsLayout::PyroJets();

	for (int32 Jet = 0; Jet < Nozzles.Num(); ++Jet)
	{
		JetOutlets[Jet] = Nozzles[Jet] + FVector(0.0, EffectDevices::Co2Jet.OutletHeightMetres, 0.0);
		Co2Jets.Add(&NewDevice(FString::Printf(TEXT("Co2Jet%d"), Jet), Co2System, JetOutlets[Jet], Jet));
	}

	Plumes = PlumeBlock::FindCollection(*GetWorld());
	WrittenPlumes.Reset();

	for (int32 Unit = 0; Unit < Units.Num(); ++Unit)
	{
		const FVector Burner = Units[Unit] + FVector(0.0, EffectDevices::FlameUnit.OutletHeightMetres, 0.0);
		const FVector Nozzle = Units[Unit] + FVector(0.0, EffectDevices::SparkMachine.OutletHeightMetres, 0.0);
		Burners[Unit] = Burner;
		FlameUnits.Add(&NewDevice(FString::Printf(TEXT("FlameUnit%d"), Unit), FlameSystem, Burner, Unit));
		SparkMachines.Add(&NewDevice(FString::Printf(TEXT("SparkMachine%d"), Unit), SparkSystem, Nozzle, Unit));

		// A point light's source length runs along its x axis: pitched up, the capsule stands along the flame.
		UPointLightComponent& Flame = NewLight(FString::Printf(TEXT("FlameLight%d"), Unit), Burner, FlameLightRadius, FlameLightReach);
		Flame.SetRelativeRotation(FRotator(90.0, 0.0, 0.0));
		Flame.Temperature = static_cast<float>(EffectDevices::FlameUnit.SootKelvin);
		Flame.CastShadows = false;
		FlameLights.Add(&Flame);

		UPointLightComponent& Sparks = NewLight(FString::Printf(TEXT("SparkLight%d"), Unit), Nozzle + FVector(0.0, SparkLightHeight, 0.0), SparkLightRadius, SparkLightReach);
		Sparks.Temperature = SparkLightKelvin;
		Sparks.CastShadows = false;
		SparkLights.Add(&Sparks);
	}

	// The judging lights: a flagship head's output from the front of house and from behind, to judge the effects under real fixture output while the rig is not yet there.
	const FVector Target(0.0, 3.5, 5.2);
	const FVector Mounts[] = {FVector(0.0, 9.0, 24.0), FVector(-3.0, 11.0, -3.0)};
	for (int32 Mount = 0; Mount < UE_ARRAY_COUNT(Mounts); ++Mount)
	{
		USpotLightComponent& Spot = NewPiece<USpotLightComponent>(*FString::Printf(TEXT("EffectsJudgingLight%d"), Mount), *this);
		Spot.SetRelativeLocation(StageSpace::Position(Mounts[Mount]));
		Spot.SetRelativeRotation((StageSpace::Position(Target) - StageSpace::Position(Mounts[Mount])).Rotation());
		Spot.SetIntensityUnits(ELightUnits::Lumens);
		Spot.bUseTemperature = true;
		Spot.Temperature = Mount == 0 ? 6500.0f : 8000.0f;
		Spot.OuterConeAngle = 18.0f;
		Spot.InnerConeAngle = 12.0f;
		Spot.AttenuationRadius = 6000.0f;
		Spot.bAllowMegaLights = true;
		// What is judged is how the light falls on the effects, which its own shaft through the haze would hide.
		Spot.SetVolumetricScatteringIntensity(0.0f);
		Spot.SetVisibility(false);
		Spot.MarkRenderStateDirty();
		JudgingLights.Add(&Spot);
	}
}

void UPerihelionEffectsPart::Draw(UNiagaraComponent& Component, FDrawnShot& Drawn, const bool bIsDrawn, const FDeviceShot& Shot, const float ValveSeconds, const TCHAR* SpeedParameter, const float Speed, const TCHAR* RateParameter, const float Rate)
{
	if (!bIsDrawn)
	{
		if (Drawn.bIsDrawn)
		{
			Component.DeactivateImmediate();
			Component.SetVisibility(false);
			Drawn.bIsDrawn = false;
		}

		return;
	}

	const bool bIsNewShot = !Drawn.bIsDrawn || Drawn.ValveSeconds != ValveSeconds || Drawn.Speed != Speed || Drawn.Rate != Rate;

	if (bIsNewShot)
	{
		Component.SetVariableFloat(FName(EffectDevices::SystemParameters::ValveSeconds), ValveSeconds);

		if (SpeedParameter)
		{
			Component.SetVariableFloat(FName(SpeedParameter), Speed);
		}

		if (RateParameter)
		{
			Component.SetVariableFloat(FName(RateParameter), Rate);
		}

		Component.SetVisibility(true);
		Component.SetDesiredAge(static_cast<float>(Shot.SinceFiredSeconds));
		Component.Activate(true);
		Drawn = FDrawnShot{.bIsDrawn = true, .ValveSeconds = ValveSeconds, .Speed = Speed, .Rate = Rate};
	}

	// The system follows its desired age, and starts over when the age runs backwards (a new shot, or the transport moved back).
	Component.SetDesiredAge(static_cast<float>(Shot.SinceFiredSeconds));
}

void UPerihelionEffectsPart::Shine(UPointLightComponent& Light, const double Flux)
{
	const bool bShines = Flux > 0.0;

	if (Light.IsVisible() != bShines)
	{
		Light.SetVisibility(bShines);
	}

	if (bShines && Light.Intensity != static_cast<float>(Flux))
	{
		Light.SetIntensity(static_cast<float>(Flux));
	}
}

void UPerihelionEffectsPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	ShownDevices = Frame.Show.Effects.Devices;
	bIsShownSolo = Frame.Show.bIsSolo;
	ShowDevices();
}

void UPerihelionEffectsPart::ShowSettings()
{
	for (TObjectIterator<UPerihelionEffectsPart> Part; Part; ++Part)
	{
		if (Part->IsRegistered() && Part->GetWorld() && Part->GetWorld()->IsGameWorld())
		{
			Part->ShowDevices();
		}
	}
}

void UPerihelionEffectsPart::ShowDevices()
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Effects);
	using namespace Perihelion;

	const FEffectDevicesState& Devices = ShownDevices;
	const bool bIsShown = !bIsShownSolo && EffectsShown.GetValueOnGameThread();
	const bool bCastsShadows = FlameShadows.GetValueOnGameThread();

	for (UPointLightComponent* const Spot : JudgingLights)
	{
		Shine(*Spot, JudgingLumens.GetValueOnGameThread());
	}

	for (int32 Jet = 0; Jet < Co2Jets.Num() && Jet < JetCount; ++Jet)
	{
		const FCo2JetState& State = Devices.Co2Jets[Jet];
		const bool bIsDrawn = bIsShown && EffectDevices::IsShowing(State.Shot, EffectDevices::Co2VisibleSeconds(State.Shot));
		Draw(*Co2Jets[Jet], DrawnJets[Jet], bIsDrawn, State.Shot, static_cast<float>(State.Shot.DurationSeconds), nullptr, -1.0f, nullptr, -1.0f);
	}

	for (int32 Unit = 0; Unit < FlameUnits.Num() && Unit < FlameUnitCount; ++Unit)
	{
		const FFlameUnitState& State = Devices.FlameUnits[Unit];
		const EffectDevices::FFlameBurn Burn = EffectDevices::FlameAt(State);
		const double Height = State.bIsBigFlame ? EffectDevices::FlameUnit.BigFlameHeightMetres : EffectDevices::FlameUnit.HeightMetres;
		const float Valve = static_cast<float>(FMath::Max(State.Shot.DurationSeconds, EffectDevices::FlameUnit.MinimumBurnSeconds));
		const bool bIsDrawn = bIsShown && State.bIsArmed && EffectDevices::IsShowing(State.Shot, EffectDevices::FlameVisibleSeconds(State.Shot));
		Draw(*FlameUnits[Unit], DrawnFlames[Unit], bIsDrawn, State.Shot, Valve, EffectDevices::SystemParameters::FlameSpeed, static_cast<float>(EffectDevices::FlameSpeedFor(Height)), nullptr, -1.0f);

		UPointLightComponent& Light = *FlameLights[Unit];
		Shine(Light, bIsShown ? Burn.LuminousFlux : 0.0);

		if ((Light.CastShadows != 0) != bCastsShadows)
		{
			Light.SetCastShadows(bCastsShadows);
		}

		if (Light.IsVisible())
		{
			const FVector Middle = StageSpace::Position(Burners[Unit] + FVector(0.0, Burn.HeightMetres / 2.0, 0.0));
			const float Length = static_cast<float>(Burn.HeightMetres * StageSpace::CentimetresPerMetre);

			if (!Light.GetRelativeLocation().Equals(Middle, 0.01))
			{
				Light.SetRelativeLocation(Middle);
			}

			if (Light.SourceLength != Length)
			{
				Light.SetSourceLength(Length);
			}
		}
	}

	for (int32 Machine = 0; Machine < SparkMachines.Num() && Machine < SparkMachineCount; ++Machine)
	{
		const FSparkMachineState& State = Devices.SparkMachines[Machine];
		const bool bIsDrawn = bIsShown && EffectDevices::IsShowing(State.Shot, EffectDevices::SparksVisibleSeconds(State.Shot));
		const float Speed = bIsDrawn ? static_cast<float>(EffectDevices::LaunchSpeedFor(FMath::Clamp(State.HeightMetres, EffectDevices::SparkMachine.MinimumHeightMetres, EffectDevices::SparkMachine.MaximumHeightMetres))) : -1.0f;
		Draw(*SparkMachines[Machine], DrawnSparks[Machine], bIsDrawn, State.Shot, static_cast<float>(State.Shot.DurationSeconds), EffectDevices::SystemParameters::LaunchSpeed, Speed, EffectDevices::SystemParameters::GranuleRate,
			static_cast<float>(EffectDevices::GranuleRate(State)));
		Shine(*SparkLights[Machine], bIsShown ? EffectDevices::FountainFluxAt(State) : 0.0);
	}

	WritePlumes(bIsShown ? Devices : FEffectDevicesState());
}

void UPerihelionEffectsPart::WritePlumes(const Perihelion::FEffectDevicesState& Devices)
{
	if (!Plumes)
	{
		return;
	}

	const Perihelion::PlumeBlock::FBlock Block = Perihelion::PlumeBlock::BlockOf(Devices, JetOutlets);

	if (Block.Count > 0 || WrittenPlumes != 0)
	{
		Perihelion::PlumeBlock::Write(*Plumes, Block);
		WrittenPlumes = Block.Count;
	}
}

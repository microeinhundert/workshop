#include "Effects/EffectsPart.h"

#include "Algo/AnyOf.h"
#include "Bench/PartTiming.h"
#include "Components/PointLightComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/World.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialParameterCollection.h"
#include "NiagaraComponent.h"
#include "NiagaraSystem.h"
#include "UObject/UObjectIterator.h"

#include "EffectDevices.h"
#include "Effects/EffectSettings.h"
#include "PlumeBlock.h"
#include "PropsLayout.h"
#include "RigLights.h"
#include "StageAssets.h"
#include "StageSpace.h"
#include "StrobeField.h"

namespace
{
	using namespace Perihelion;

	/**
	 * A flame's light as a source: a capsule as wide as the column, metres, glowing at the soot's temperature.
	 */
	constexpr double FlameLightRadius = 0.4;

	/**
	 * A fountain's light: a ball in the middle of its burning granules, as wide as the spray, metres.
	 */
	constexpr double SparkLightRadius = 0.7;
	constexpr float SparkLightKelvin = static_cast<float>(EffectDevices::SparkMachine.BurningKelvin);

	/**
	 * Longer than any shot shows, seconds: the step within which a device's system goes straight to an age.
	 */
	constexpr float LongestShotSeconds = 3600.0f;

	/**
	 * The longest a frame of the game lasts, seconds: a device's system
	 * further behind its shot than this was left behind by a jump of the show.
	 */
	constexpr float LongestFrameSeconds = 0.1f;

	/**
	 * The step a system takes last to a moment the show jumped to, seconds: a frame of the show at sixty a second.
	 */
	constexpr float LastStepSeconds = 1.0f / 60.0f;

	/**
	 * How far the effects' lights reach, metres: a flame lights the whole hall faintly, a fountain the front of it.
	 */
	constexpr double FlameLightReach = 60.0;
	constexpr double SparkLightReach = 25.0;

	/**
	 * What it costs and shows is measured by turning it off (#2538).
	 */
	TAutoConsoleVariable<bool> FogFollows(TEXT("Perihelion.Effects.FogFollows"), true,
		TEXT("Whether the haze is lit afresh in a frame in which the effects' light changes, so a flame's glow goes out with it; 0 blends every frame from the last as the engine does, which leaves the glow behind."));

	/**
	 * Off by default: in one alternated run at 7.8 s, the ten shadowed flames cost 11.5 to 15.5 ms more
	 * a frame than unshadowed ones (Lumen's scene lighting 6.9 to 8 ms, MegaLights 4.2 to 7.5 ms) at
	 * the front row, floor and crane Views, on top of the 3.6 to 6.2 ms the effects cost unshadowed.
	 */
	TAutoConsoleVariable<bool> FlameShadows(TEXT("Perihelion.Effects.FlameShadows"), false, TEXT("Whether the flames' lights cast shadows: the trusses, the heads and the players throw them across the deck and the haze."));

	/**
	 * Whether the fountains' lights cast shadows, to measure what they cost beside the flames'.
	 */
	TAutoConsoleVariable<bool> SparkShadows(TEXT("Perihelion.Effects.SparkShadows"), false, TEXT("Whether the spark fountains' lights cast shadows, on surfaces and in the haze."));

	/**
	 * Has a light cast shadows or none.
	 */
	void Shadow(UPointLightComponent& Light, const bool bCastsShadows)
	{
		if ((Light.CastShadows != 0) != bCastsShadows)
		{
			Light.SetCastShadows(bCastsShadows);
		}
	}

	/**
	 * Shows the devices again where a setting they read changes.
	 */
	const FAutoConsoleVariableSink EffectsSettingsSink(FConsoleCommandDelegate::CreateLambda([]() {
		static bool bIsShownSetting = true;
		static bool bMarchedSetting = true;
		static float JudgingSetting = 0.0f;
		static bool bShadowSetting = false;
		static bool bSparkShadowSetting = false;
		const bool bIsShown = EffectSettings::AreShown();
		const bool bIsMarched = EffectSettings::AreJetsMarched();
		const float Judging = EffectSettings::JudgingLumens();
		const bool bCastsShadows = FlameShadows.GetValueOnGameThread();
		const bool bSparksCastShadows = SparkShadows.GetValueOnGameThread();

		if (bIsShownSetting != bIsShown || bMarchedSetting != bIsMarched || JudgingSetting != Judging || bShadowSetting != bCastsShadows || bSparkShadowSetting != bSparksCastShadows)
		{
			bSparkShadowSetting = bSparksCastShadows;
			bIsShownSetting = bIsShown;
			bMarchedSetting = bIsMarched;
			JudgingSetting = Judging;
			bShadowSetting = bCastsShadows;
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
	// The piece is registered already, where `SetAutoActivate` leaves the flag as it was and
	// only warns, so the flag is cleared directly: a device runs only while its show fires it.
	Device.bAutoActivate = false;
	Device.SetRelativeLocation(StageSpace::Position(Outlet));
	Device.SetAsset(System);
	// The system goes to the shot's age however far it jumps. A lightweight emitter's particles are a
	// closed function of its age, so a held moment draws the same particles in every run. Only a system
	// ticked on its own follows its desired age: a batched one ticks on the world's time whatever its
	// mode (`UNiagaraComponent::TickComponent`), and `DesiredAgeNoSeek` would restart a jump of more
	// than five seek steps at one step, drawing a held moment at whatever age the first frames left.
	Device.SetForceSolo(true);
	Device.SetAgeUpdateMode(ENiagaraAgeUpdateMode::DesiredAge);
	// By itself the engine steps such a system in whole thirtieths of a second, so a flame would
	// run in jerks beside a show drawn at sixty frames a second; a closed form takes any step.
	Device.SetLockDesiredAgeDeltaTimeToSeekDelta(false);
	Device.SetSeekDelta(LongestShotSeconds);
	Device.SetRandomSeedOffset(Seed);
	// Fire, fog and sparks are no solid thing, but the engine puts their particles'
	// squares into its ray-traced scene, where a laser would end on one.
	Device.SetVisibleInRayTracing(false);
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

	Plumes = PlumeBlock::FindCollection();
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

		UPointLightComponent& Sparks = NewLight(FString::Printf(TEXT("SparkLight%d"), Unit), Nozzle, SparkLightRadius, SparkLightReach);
		Sparks.Temperature = SparkLightKelvin;
		Sparks.CastShadows = false;
		SparkLights.Add(&Sparks);
	}

	for (int32 Mount = 0; Mount < EffectSettings::JudgingMounts.Num(); ++Mount)
	{
		const FVector Hung = StageSpace::Position(EffectSettings::JudgingMounts[Mount]);
		USpotLightComponent& Spot = NewPiece<USpotLightComponent>(*FString::Printf(TEXT("EffectsJudgingLight%d"), Mount), *this);
		Spot.SetRelativeLocation(Hung);
		Spot.SetRelativeRotation((StageSpace::Position(EffectSettings::JudgingTarget) - Hung).Rotation());
		Spot.SetIntensityUnits(ELightUnits::Lumens);
		Spot.bUseTemperature = true;
		Spot.Temperature = Mount == 0 ? 6500.0f : 8000.0f;
		Spot.OuterConeAngle = static_cast<float>(EffectSettings::JudgingConeDegrees);
		Spot.InnerConeAngle = static_cast<float>(EffectSettings::JudgingFlatDegrees);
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

	const float Age = static_cast<float>(Shot.SinceFiredSeconds);
	const bool bIsNewShot = !Drawn.bIsDrawn || Drawn.ValveSeconds != ValveSeconds || Drawn.Speed != Speed || Drawn.Rate != Rate || Age < Drawn.Age;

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
		Component.SetDesiredAge(0.0f);
		Component.Activate(true);
		Drawn = FDrawnShot{.bIsDrawn = true, .ValveSeconds = ValveSeconds, .Speed = Speed, .Rate = Rate};
	}

	// A particle's speed, which its streak and its motion blur are drawn from, is how far it came in the system's
	// last step: a jump of the show is taken in one step to a frame before the moment, so the last is a frame's.
	if (const float Behind = Age - Drawn.Age; Behind > LongestFrameSeconds)
	{
		Component.AdvanceSimulation(1, Behind - LastStepSeconds);
	}

	Component.SetDesiredAge(Age);
	Drawn.Age = Age;
}

void UPerihelionEffectsPart::BeginPlay()
{
	Super::BeginPlay();

	// The engine leaves a system out of the picture while the pipelines it is drawn with compile, which takes
	// longer than a flame burns: they are compiled as the game begins, not as a device first fires. They are
	// the system's as an instance of it draws them, so each device has its instance made, idle until its shot.
	for (const TArray<TObjectPtr<UNiagaraComponent>>* const Devices : {&Co2Jets, &FlameUnits, &SparkMachines})
	{
		for (UNiagaraComponent* const Device : *Devices)
		{
			if (Device->GetAsset())
			{
				TArray<UMaterialInterface*> Materials;
				Device->GetUsedMaterials(Materials);

				// Until a material's shaders are compiled the engine draws its grey default in its place.
				for (UMaterialInterface* const Material : Materials)
				{
					Material->EnsureIsComplete();
				}

				Device->InitializeSystem();
				Device->PrecachePSOs();
			}
		}
	}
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
	FieldLumens = StrobeField::FluxOf(Frame.Strobes).GetLuminance();
	ShowDevices();

	const bool bShines = Algo::AnyOf(Frame.Fixtures, [](const Perihelion::FFixtureState& State) {
		return Perihelion::RigLights::Output(State) >= Perihelion::RigLights::DarkOutput;
	});

	// The engine lights the haze, and makes the pipelines for it, only in a frame with a light.
	if (bShines && FogFollows.GetValueOnGameThread())
	{
		FogHistory.Warm();
	}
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
	const bool bIsShown = EffectSettings::AreShown();
	const bool bHasPuffs = bIsShown && !EffectSettings::AreJetsMarched();

	for (UPointLightComponent* const Spot : JudgingLights)
	{
		Shine(*Spot, EffectSettings::JudgingLumens());
	}

	for (int32 Jet = 0; Jet < Co2Jets.Num() && Jet < JetCount; ++Jet)
	{
		const FCo2JetState& State = Devices.Co2Jets[Jet];
		const bool bIsDrawn = bHasPuffs && EffectDevices::IsShowing(State.Shot, EffectDevices::Co2VisibleSeconds(State.Shot));
		Draw(*Co2Jets[Jet], DrawnJets[Jet], bIsDrawn, State.Shot, static_cast<float>(State.Shot.DurationSeconds), nullptr, -1.0f, nullptr, -1.0f);
	}

	for (int32 Unit = 0; Unit < FlameUnits.Num() && Unit < FlameUnitCount; ++Unit)
	{
		ShowFlame(Unit);
	}

	for (int32 Machine = 0; Machine < SparkMachines.Num() && Machine < SparkMachineCount; ++Machine)
	{
		ShowSparks(Machine);
	}

	WritePlumes(bIsShown ? Devices : FEffectDevicesState());
	FollowLight();
}

void UPerihelionEffectsPart::ShowFlame(const int32 Unit)
{
	using namespace Perihelion;

	const FFlameUnitState& State = ShownDevices.FlameUnits[Unit];
	const bool bIsShown = EffectSettings::AreShown();
	const EffectDevices::FFlameBurn Burn = EffectDevices::FlameAt(State);
	const double Height = State.bIsBigFlame ? EffectDevices::FlameUnit.BigFlameHeightMetres : EffectDevices::FlameUnit.HeightMetres;
	const float Valve = static_cast<float>(FMath::Max(State.Shot.DurationSeconds, EffectDevices::FlameUnit.MinimumBurnSeconds));
	const bool bIsDrawn = bIsShown && State.bIsArmed && EffectDevices::IsShowing(State.Shot, EffectDevices::FlameVisibleSeconds(State.Shot));
	Draw(*FlameUnits[Unit], DrawnFlames[Unit], bIsDrawn, State.Shot, Valve, EffectDevices::SystemParameters::FlameSpeed, static_cast<float>(EffectDevices::FlameSpeedFor(Height)), nullptr, -1.0f);

	UPointLightComponent& Light = *FlameLights[Unit];
	Shine(Light, bIsShown ? Burn.LuminousFlux : 0.0);
	Shadow(Light, FlameShadows.GetValueOnGameThread());

	if (!Light.IsVisible())
	{
		return;
	}

	const FVector Middle = StageSpace::Position(Burners[Unit] + FVector(0.0, Burn.MiddleMetres, 0.0));
	const float Length = static_cast<float>((Burn.HeightMetres - Burn.FootMetres) * StageSpace::CentimetresPerMetre);

	if (!Light.GetRelativeLocation().Equals(Middle, 0.01))
	{
		Light.SetRelativeLocation(Middle);
	}

	if (Light.SourceLength != Length)
	{
		Light.SetSourceLength(Length);
	}
}

void UPerihelionEffectsPart::ShowSparks(const int32 Machine)
{
	using namespace Perihelion;

	const FSparkMachineState& State = ShownDevices.SparkMachines[Machine];
	const bool bIsShown = EffectSettings::AreShown();
	const bool bIsDrawn = bIsShown && EffectDevices::IsShowing(State.Shot, EffectDevices::SparksVisibleSeconds(State.Shot));
	const float Speed = bIsDrawn ? static_cast<float>(EffectDevices::LaunchSpeedFor(FMath::Clamp(State.HeightMetres, EffectDevices::SparkMachine.MinimumHeightMetres, EffectDevices::SparkMachine.MaximumHeightMetres))) : -1.0f;
	Draw(*SparkMachines[Machine], DrawnSparks[Machine], bIsDrawn, State.Shot, static_cast<float>(State.Shot.DurationSeconds), EffectDevices::SystemParameters::LaunchSpeed, Speed, EffectDevices::SystemParameters::GranuleRate,
		static_cast<float>(EffectDevices::GranuleRate(State)));

	UPointLightComponent& Light = *SparkLights[Machine];
	Shine(Light, bIsShown ? EffectDevices::FountainFluxAt(State) : 0.0);
	Shadow(Light, SparkShadows.GetValueOnGameThread());

	if (Light.IsVisible())
	{
		Light.SetRelativeLocation(SparkMachines[Machine]->GetRelativeLocation() + FVector(0.0, 0.0, EffectDevices::FountainMiddleAt(State) * StageSpace::CentimetresPerMetre));
	}
}

void UPerihelionEffectsPart::FollowLight()
{
	double Lumens = FieldLumens;

	for (const TArray<TObjectPtr<UPointLightComponent>>* const Lights : {&FlameLights, &SparkLights})
	{
		for (const UPointLightComponent* const Light : *Lights)
		{
			Lumens += Light->IsVisible() ? Light->Intensity : 0.0;
		}
	}

	if (FogFollows.GetValueOnGameThread())
	{
		FogHistory.Follow(Lumens);
	}
	else
	{
		FogHistory.Release();
	}
}

UPerihelionEffectsPart::UPerihelionEffectsPart()
{
	PrimaryComponentTick.bCanEverTick = true;
	PrimaryComponentTick.bTickEvenWhenPaused = true;
}

void UPerihelionEffectsPart::TickComponent(const float DeltaTime, const ELevelTick TickType, FActorComponentTickFunction* const ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
	FogHistory.ReleaseWhereIdle();
}

void UPerihelionEffectsPart::OnUnregister()
{
	FogHistory.Release();
	Super::OnUnregister();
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
		Perihelion::PlumeBlock::Write(*GetWorld(), *Plumes, Block);
		WrittenPlumes = Block.Count;
	}
}

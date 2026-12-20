#include "Effects/EffectsPart.h"

#include "Bench/PartTiming.h"
#include "Components/PointLightComponent.h"
#include "Components/SpotLightComponent.h"
#include "NiagaraComponent.h"
#include "NiagaraSystem.h"

#include "EffectDevices.h"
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

	TAutoConsoleVariable<bool> FlameShadows(TEXT("Perihelion.Effects.FlameShadows"), true, TEXT("Whether the flames' lights cast shadows: the trusses, the heads and the players throw them across the deck and the haze."));

	/** Creates a component of the owner, attached to the part, as the stage builds its pieces. */
	template <typename TComponent> TComponent& NewPiece(USceneComponent& Part, const FString& Name)
	{
		AActor& Owner = *Part.GetOwner();

		if (UObject* const Earlier = StaticFindObjectFast(nullptr, &Owner, *Name))
		{
			Earlier->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional);
		}

		TComponent& Piece = *NewObject<TComponent>(&Owner, *Name);
		Piece.CreationMethod = EComponentCreationMethod::Instance;
		Piece.SetupAttachment(&Part);
		Owner.AddInstanceComponent(&Piece);
		Piece.SetMobility(EComponentMobility::Movable);

		return Piece;
	}

	void Register(USceneComponent& Piece)
	{
		if (Piece.GetOwner()->GetWorld())
		{
			Piece.RegisterComponent();
		}
	}

	/** A device's Niagara system, held at the age the stage gives it, drawn from its outlet. */
	UNiagaraComponent& NewDevice(USceneComponent& Part, const FString& Name, UNiagaraSystem* System, const FVector& Outlet, const int32 Seed)
	{
		UNiagaraComponent& Device = NewPiece<UNiagaraComponent>(Part, Name);
		Device.SetRelativeLocation(StageSpace::Position(Outlet));
		Device.SetAutoActivate(false);
		Device.SetAsset(System);
		Device.SetAgeUpdateMode(ENiagaraAgeUpdateMode::DesiredAgeNoSeek);
		Device.SetRandomSeedOffset(Seed);
		Device.SetVisibility(false);
		Register(Device);

		return Device;
	}

	UPointLightComponent& NewLight(USceneComponent& Part, const FString& Name, const FVector& Where, const double RadiusMetres, const double ReachMetres)
	{
		UPointLightComponent& Light = NewPiece<UPointLightComponent>(Part, Name);
		Light.SetRelativeLocation(StageSpace::Position(Where));
		Light.SetIntensityUnits(ELightUnits::Lumens);
		Light.bUseInverseSquaredFalloff = true;
		Light.bUseTemperature = true;
		Light.SourceRadius = static_cast<float>(RadiusMetres * StageSpace::CentimetresPerMetre);
		Light.AttenuationRadius = static_cast<float>(ReachMetres * StageSpace::CentimetresPerMetre);
		Light.bAllowMegaLights = true;
		Light.bAffectTranslucentLighting = false;
		Light.SetVisibility(false);
		Register(Light);

		return Light;
	}

	UNiagaraSystem* LoadSystem(const TCHAR* Name)
	{
		return LoadObject<UNiagaraSystem>(nullptr, *StageAssets::ObjectPath(EffectDevices::SystemPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
	}

	/** Whether a shot still shows something at its moment. */
	bool Shows(const FDeviceShot& Shot, const double VisibleSeconds)
	{
		return Shot.bHasFired && Shot.SinceFiredSeconds >= 0.0 && Shot.SinceFiredSeconds < VisibleSeconds;
	}
}

void UPerihelionEffectsPart::Assemble()
{
	for (const auto* Pieces : {&Co2Jets, &FlameUnits, &SparkMachines})
	{
		for (UNiagaraComponent* const Piece : *Pieces)
		{
			if (Piece)
			{
				Piece->DestroyComponent();
			}
		}
	}

	for (const auto* Pieces : {&FlameLights, &SparkLights, &JudgingLights})
	{
		for (UPointLightComponent* const Piece : *Pieces)
		{
			if (Piece)
			{
				Piece->DestroyComponent();
			}
		}
	}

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
		Co2Jets.Add(&NewDevice(*this, FString::Printf(TEXT("Co2Jet%d"), Jet), Co2System, Nozzles[Jet] + FVector(0.0, EffectDevices::Co2Jet.OutletHeightMetres, 0.0), Jet));
	}

	for (int32 Unit = 0; Unit < Units.Num(); ++Unit)
	{
		const FVector Burner = Units[Unit] + FVector(0.0, EffectDevices::FlameUnit.OutletHeightMetres, 0.0);
		const FVector Nozzle = Units[Unit] + FVector(0.0, EffectDevices::SparkMachine.OutletHeightMetres, 0.0);
		Burners[Unit] = Burner;
		FlameUnits.Add(&NewDevice(*this, FString::Printf(TEXT("FlameUnit%d"), Unit), FlameSystem, Burner, Unit));
		SparkMachines.Add(&NewDevice(*this, FString::Printf(TEXT("SparkMachine%d"), Unit), SparkSystem, Nozzle, Unit));

		// A point light's source length runs along its x axis: pitched up, the capsule stands along the flame.
		UPointLightComponent& Flame = NewLight(*this, FString::Printf(TEXT("FlameLight%d"), Unit), Burner, FlameLightRadius, FlameLightReach);
		Flame.SetRelativeRotation(FRotator(90.0, 0.0, 0.0));
		Flame.Temperature = static_cast<float>(EffectDevices::FlameUnit.SootKelvin);
		Flame.CastShadows = true;
		FlameLights.Add(&Flame);

		UPointLightComponent& Sparks = NewLight(*this, FString::Printf(TEXT("SparkLight%d"), Unit), Nozzle + FVector(0.0, SparkLightHeight, 0.0), SparkLightRadius, SparkLightReach);
		Sparks.Temperature = SparkLightKelvin;
		Sparks.CastShadows = false;
		SparkLights.Add(&Sparks);
	}

	// The judging lights: a flagship head's output from the front of house and from behind, to judge the effects under real fixture output while the rig is not yet there.
	const FVector Target(0.0, 3.5, 5.2);
	const FVector Mounts[] = {FVector(0.0, 9.0, 24.0), FVector(-3.0, 11.0, -3.0)};
	for (int32 Mount = 0; Mount < UE_ARRAY_COUNT(Mounts); ++Mount)
	{
		USpotLightComponent& Spot = NewPiece<USpotLightComponent>(*this, FString::Printf(TEXT("EffectsJudgingLight%d"), Mount));
		Spot.SetRelativeLocation(StageSpace::Position(Mounts[Mount]));
		Spot.SetRelativeRotation((StageSpace::Position(Target) - StageSpace::Position(Mounts[Mount])).Rotation());
		Spot.SetIntensityUnits(ELightUnits::Lumens);
		Spot.bUseTemperature = true;
		Spot.Temperature = Mount == 0 ? 6500.0f : 8000.0f;
		Spot.OuterConeAngle = 18.0f;
		Spot.InnerConeAngle = 12.0f;
		Spot.AttenuationRadius = 6000.0f;
		Spot.bAllowMegaLights = true;
		Spot.SetVisibility(false);
		::Register(Spot);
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

void UPerihelionEffectsPart::ApplyFrame(const Perihelion::FShowFrame& Frame)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Effects);
	using namespace Perihelion;

	const FEffectDevicesState& Devices = Frame.Show.Effects.Devices;
	const bool bIsShown = !Frame.Show.bIsSolo && EffectsShown.GetValueOnGameThread();
	const bool bCastsShadows = FlameShadows.GetValueOnGameThread();

	for (UPointLightComponent* const Spot : JudgingLights)
	{
		Shine(*Spot, JudgingLumens.GetValueOnGameThread());
	}

	for (int32 Jet = 0; Jet < Co2Jets.Num() && Jet < JetCount; ++Jet)
	{
		const FCo2JetState& State = Devices.Co2Jets[Jet];
		const bool bIsDrawn = bIsShown && Shows(State.Shot, EffectDevices::Co2VisibleSeconds(State.Shot));
		Draw(*Co2Jets[Jet], DrawnJets[Jet], bIsDrawn, State.Shot, static_cast<float>(State.Shot.DurationSeconds), nullptr, -1.0f, nullptr, -1.0f);
	}

	for (int32 Unit = 0; Unit < FlameUnits.Num() && Unit < FlameUnitCount; ++Unit)
	{
		const FFlameUnitState& State = Devices.FlameUnits[Unit];
		const EffectDevices::FFlameBurn Burn = EffectDevices::FlameAt(State);
		const double Height = State.bIsBigFlame ? EffectDevices::FlameUnit.BigFlameHeightMetres : EffectDevices::FlameUnit.HeightMetres;
		const float Valve = static_cast<float>(FMath::Max(State.Shot.DurationSeconds, EffectDevices::FlameUnit.MinimumBurnSeconds));
		const bool bIsDrawn = bIsShown && State.bIsArmed && Shows(State.Shot, EffectDevices::FlameVisibleSeconds(State.Shot));
		Draw(*FlameUnits[Unit], DrawnFlames[Unit], bIsDrawn, State.Shot, Valve, EffectDevices::SystemParameters::FlameSpeed, static_cast<float>(EffectDevices::FlameSpeedFor(Height)), nullptr, -1.0f);

		UPointLightComponent& Light = *FlameLights[Unit];
		Shine(Light, bIsShown ? Burn.LuminousFlux : 0.0);

		if (Light.CastShadows != bCastsShadows)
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
		const bool bIsDrawn = bIsShown && Shows(State.Shot, EffectDevices::SparksVisibleSeconds(State.Shot));
		const float Speed = bIsDrawn ? static_cast<float>(EffectDevices::LaunchSpeedFor(FMath::Clamp(State.HeightMetres, EffectDevices::SparkMachine.MinimumHeightMetres, EffectDevices::SparkMachine.MaximumHeightMetres))) : -1.0f;
		Draw(*SparkMachines[Machine], DrawnSparks[Machine], bIsDrawn, State.Shot, static_cast<float>(State.Shot.DurationSeconds), EffectDevices::SystemParameters::LaunchSpeed, Speed, EffectDevices::SystemParameters::GranuleRate,
			static_cast<float>(EffectDevices::GranuleRate(State)));
		Shine(*SparkLights[Machine], bIsShown ? EffectDevices::FountainFluxAt(State) : 0.0);
	}
}

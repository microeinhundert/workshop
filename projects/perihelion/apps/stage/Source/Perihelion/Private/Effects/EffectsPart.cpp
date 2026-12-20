#include "Effects/EffectsPart.h"

#include "Bench/PartTiming.h"
#include "Components/PointLightComponent.h"

#include "PropsLayout.h"
#include "ShowFrame.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/** The fireball's centre over its flame unit, metres: a column of flame about five metres tall. */
	constexpr double FireballHeight = 2.5;

	/** The fireball's luminous flux at its height, lumens: a propane burst lights the front of the hall like a bank of wash lights. */
	constexpr double FireballFlux = 60000.0;

	/** The fireball's colour, kelvin: a propane flame's warm white. */
	constexpr float FireballTemperature = 1900.0f;

	/** The fireball's size as a light source, metres: its radius. */
	constexpr double FireballRadius = 1.2;

	/** How far a fireball lights, metres: the front half of the hall. */
	constexpr double FireballReach = 45.0;
}

void UPerihelionEffectsPart::Assemble()
{
	for (UPointLightComponent* const Fireball : Fireballs)
	{
		if (Fireball)
		{
			Fireball->DestroyComponent();
		}
	}

	Fireballs.Reset();
	AActor& Owner = *GetOwner();
	int32 Index = 0;

	for (const FVector& Jet : PropsLayout::PyroJets())
	{
		const FName Name(*FString::Printf(TEXT("Fireball%d"), Index++));

		if (UObject* const Earlier = StaticFindObjectFast(nullptr, &Owner, Name))
		{
			Earlier->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional);
		}

		UPointLightComponent* const Fireball = NewObject<UPointLightComponent>(&Owner, Name);
		Fireball->CreationMethod = EComponentCreationMethod::Instance;
		Fireball->SetupAttachment(this);
		Owner.AddInstanceComponent(Fireball);
		Fireball->SetMobility(EComponentMobility::Movable);
		Fireball->SetRelativeLocation(StageSpace::Position(Jet + FVector(0.0, FireballHeight, 0.0)));
		Fireball->SetIntensityUnits(ELightUnits::Lumens);
		Fireball->bUseInverseSquaredFalloff = true;
		Fireball->bUseTemperature = true;
		Fireball->Temperature = FireballTemperature;
		Fireball->SourceRadius = static_cast<float>(FireballRadius * StageSpace::CentimetresPerMetre);
		Fireball->AttenuationRadius = static_cast<float>(FireballReach * StageSpace::CentimetresPerMetre);
		Fireball->bAllowMegaLights = true;
		Fireball->CastShadows = false;
		Fireball->bAffectTranslucentLighting = false;
		Fireball->SetVisibility(false);

		if (Owner.GetWorld())
		{
			Fireball->RegisterComponent();
		}

		Fireballs.Add(Fireball);
	}
}

void UPerihelionEffectsPart::ApplyFrame(const Perihelion::FShowFrame& Frame)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Effects);
	const double Level = Frame.Show.bIsSolo ? 0.0 : FMath::Clamp(Frame.Show.Effects.FlameLevel, 0.0, 1.0);
	const bool bBurns = Level > 0.0;
	const float Flux = static_cast<float>(FireballFlux * Level);

	for (UPointLightComponent* const Fireball : Fireballs)
	{
		if (!Fireball)
		{
			continue;
		}

		if (Fireball->IsVisible() != bBurns)
		{
			Fireball->SetVisibility(bBurns);
		}

		if (bBurns && Fireball->Intensity != Flux)
		{
			Fireball->SetIntensity(Flux);
		}
	}
}

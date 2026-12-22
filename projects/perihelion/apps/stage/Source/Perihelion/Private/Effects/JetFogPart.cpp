#include "Effects/JetFogPart.h"

#include "Algo/AnyOf.h"
#include "Bench/PartTiming.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "UObject/UObjectIterator.h"

#include "EffectDevices.h"
#include "Effects/EffectSettings.h"
#include "FixtureOptics.h"
#include "JetFog.h"
#include "Light/RigLightsPart.h"
#include "PlumeBlock.h"
#include "PropsLayout.h"
#include "StageAssets.h"
#include "StageSpace.h"

/**
 * What the jets' fog says of itself.
 */
DEFINE_LOG_CATEGORY_STATIC(LogPerihelionJetFog, Log, All);

namespace
{
	using namespace Perihelion;

	/**
	 * The engine's cube, a metre across.
	 */
	constexpr const TCHAR* UnitCube = TEXT("/Engine/BasicShapes/Cube.Cube");

	/**
	 * How far under its outlet a jet's box begins, metres, so that no fog is cut at the nozzle.
	 */
	constexpr double BoxUnderOutlet = 0.2;

	/**
	 * Drawn over the beams' shafts, which cross behind a jet as often as before it: its fog hides those behind.
	 */
	constexpr int32 OverTheBeams = 1;

	/**
	 * Shows the jets again where a setting they read changes.
	 */
	const FAutoConsoleVariableSink SettingsSink(FConsoleCommandDelegate::CreateLambda([]() {
		static bool bWasShown = true;
		static bool bWasMarched = true;
		static float JudgedAt = 0.0f;
		const bool bIsShown = EffectSettings::AreShown();
		const bool bIsMarched = EffectSettings::AreJetsMarched();
		const float Judging = EffectSettings::JudgingLumens();

		if (bIsShown != bWasShown || bIsMarched != bWasMarched || Judging != JudgedAt)
		{
			bWasShown = bIsShown;
			bWasMarched = bIsMarched;
			JudgedAt = Judging;
			UPerihelionJetFogPart::ShowSettings();
		}
	}));

	/**
	 * The fog's material as the Generator wrote it, or null, with an error naming it.
	 */
	UMaterialInterface* LoadFogMaterial()
	{
		const FString Path = StageAssets::ObjectPath(StageAssets::MaterialPath(JetFog::Material));
		UMaterialInterface* const Material = LoadObject<UMaterialInterface>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (!Material)
		{
			UE_LOGFMT(LogPerihelionJetFog, Error, "The CO2 jets have no fog: the Generator has not written {Material} (npm run unreal:generate).", Path);
		}

		return Material;
	}
}

void UPerihelionJetFogPart::Build()
{
	Boxes.Reset();
	Fogs.Reset();
	Outlets.Reset();
	UStaticMesh* const Cube = LoadObject<UStaticMesh>(nullptr, UnitCube);
	UMaterialInterface* const Material = LoadFogMaterial();

	if (!Cube || !Material)
	{
		return;
	}

	const FVector Middle(0.0, JetFog::BoxSize.Y / 2.0 - BoxUnderOutlet, 0.0);

	for (const FVector& Nozzle : PropsLayout::Co2Nozzles())
	{
		const FVector& Outlet = Outlets.Add_GetRef(Nozzle + FVector(0.0, EffectDevices::Co2Jet.OutletHeightMetres, 0.0));
		const FString Name = FString::Printf(TEXT("JetFog%d"), Boxes.Num());
		UStaticMeshComponent& Box = NewPiece<UStaticMeshComponent>(*Name, *this);
		Box.SetStaticMesh(Cube);
		Box.SetRelativeTransform(StageSpace::Transform(FTransform(FQuat::Identity, Outlet + Middle, JetFog::BoxSize)));
		Box.SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Box.SetCastShadow(false);
		Box.bVisibleInRayTracing = false;
		Box.SetTranslucentSortPriority(OverTheBeams);
		Box.SetVisibility(false);
		UMaterialInstanceDynamic* const Fog = Box.CreateDynamicMaterialInstance(0, Material);
		Fog->SetVectorParameterValue(JetFog::OutletParameter, FLinearColor(Outlet));
		Boxes.Add(&Box);
		Fogs.Add(Fog);
	}
}

void UPerihelionJetFogPart::BeginPlay()
{
	Super::BeginPlay();

	for (UMaterialInstanceDynamic* const Fog : Fogs)
	{
		Fog->EnsureIsComplete();
	}
}

void UPerihelionJetFogPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	const bool bHasFog = !Frame.Show.bIsSolo && Algo::AnyOf(Frame.Show.Effects.Devices.Co2Jets, [](const FCo2JetState& Jet) {
		return EffectDevices::IsShowing(Jet.Shot, EffectDevices::Co2VisibleSeconds(Jet.Shot));
	});
	ShownJets = bHasFog ? Frame.Show.Effects.Devices.Co2Jets : TStaticArray<FCo2JetState, JetCount>();
	ShownHeads = bHasFog ? JetLights::LitHeads(Frame) : TArray<JetLights::FJetLight>();
	ShownHall = JetLights::HallLight(ShownHeads);
	ShowFogs();
}

void UPerihelionJetFogPart::ShowSettings()
{
	for (TObjectIterator<UPerihelionJetFogPart> Part; Part; ++Part)
	{
		if (Part->IsRegistered() && Part->GetWorld() && Part->GetWorld()->IsGameWorld())
		{
			Part->ShowFogs();
		}
	}
}

void UPerihelionJetFogPart::ShowFogs()
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, JetFog);
	const bool bIsMarched = EffectSettings::AreShown() && EffectSettings::AreJetsMarched();
	TArray<JetLights::FJetLight> Heads = ShownHeads;
	const UPerihelionRigLightsPart* const Rig = GetOwner()->FindComponentByClass<UPerihelionRigLightsPart>();
	UTextureRenderTarget2D* const Images = Rig ? Rig->ShownImages() : nullptr;

	// A tile means nothing without the atlas it is in, so until the rig draws one the heads light the fog as discs.
	if (Images)
	{
		for (JetLights::FJetLight& Head : Heads)
		{
			Head.Image = Rig->ShownImage(Head.Head);
		}
	}

	Heads.Append(EffectSettings::JudgingHeads());

	// The block holds the plumes that stand, from the first jet's on.
	int32 Plume = 0;

	for (int32 Jet = 0; Jet < Boxes.Num(); ++Jet)
	{
		const TOptional<PlumeBlock::FPlume> Shape = PlumeBlock::JetPlumeAt(ShownJets[Jet].Shot, Outlets[Jet]);
		const bool bIsDrawn = bIsMarched && Shape.IsSet();

		if (Boxes[Jet]->IsVisible() != bIsDrawn)
		{
			Boxes[Jet]->SetVisibility(bIsDrawn);
		}

		if (bIsDrawn)
		{
			Fogs[Jet]->SetScalarParameterValue(JetFog::PlumeParameter, static_cast<float>(Plume));
			Fogs[Jet]->SetVectorParameterValue(JetFog::HallParameter, ShownHall);
			JetFog::Light(*Fogs[Jet], JetLights::LightsOn(*Shape, Heads));

			if (Images)
			{
				Fogs[Jet]->SetTextureParameterValue(FixtureOptics::ImagesParameter, Images);
			}
		}

		Plume += Shape.IsSet() ? 1 : 0;
	}
}

#include "Air/MotesPart.h"

#include "Bench/PartTiming.h"
#include "Camera/PlayerCameraManager.h"
#include "CineCameraActor.h"
#include "CineCameraComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Texture2D.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "Materials/MaterialInstanceDynamic.h"

#include "FixtureOptics.h"
#include "Light/FrameLight.h"
#include "LightReach.h"
#include "Motes.h"
#include "ShowFrame.h"
#include "StageSpace.h"
#include "Views.h"

namespace
{
	using namespace Perihelion;

	/**
	 * Whether the motes are drawn: a switch to see and to measure the air without them.
	 */
	TAutoConsoleVariable<int32> MotesShown(TEXT("Perihelion.Air.Motes"), 1, TEXT("1 draws the dust in the beams near the camera, 0 leaves it out."));

	/**
	 * How fast a camera at a place moves at a moment, metres a second: as fast as
	 * the View whose camera stands there, or not at all where it is no View's.
	 */
	FVector SpeedOf(const FVector& Camera, const int32 Act, const double Seconds)
	{
		constexpr double Near = 0.02;
		constexpr double Step = 0.01;
		const FCameraPlaces Places = Views::Places(Act, Seconds);
		const int32 View = Places.IndexOfByPredicate([&Camera](const FVector& Place) {
			return FVector::Dist(Place, Camera) < Near;
		});

		return View == INDEX_NONE ? FVector::ZeroVector : (Views::Places(Act, Seconds + Step)[View] - Places[View]) / Step;
	}

	/**
	 * Holds the heads' beams and the lasers' stretches of a light
	 * against a block of air, which takes those that cross it.
	 */
	void Cross(const UPerihelionFrameLight& Light, Motes::FMoteLights& Block)
	{
		for (int32 Head = 0; Head < Light.Heads().Num(); ++Head)
		{
			Block.Take(Light.Heads()[Head].Beam, Light.BeamData().Slice(Head * RigLights::BeamDataFloats, RigLights::BeamDataFloats));
		}

		for (int32 Line = 0; Line < Light.LaserLines().Num(); ++Line)
		{
			Block.Take(Light.LaserLines()[Line], Light.LaserData().Slice(Line * LaserBeams::InstanceDataFloats, LaserBeams::InstanceDataFloats));
		}
	}
}

UPerihelionMotesPart::UPerihelionMotesPart()
{
	PrimaryComponentTick.bCanEverTick = true;
	PrimaryComponentTick.TickGroup = TG_PostUpdateWork;
}

void UPerihelionMotesPart::Build()
{
	Material = nullptr;
	Lit.Reset();
	Dust = NewMeshPiece(TEXT("Motes"), *this, Motes::Mesh);

	if (Dust)
	{
		// Light in the air: it casts nothing and stays out of the
		// distance fields, Lumen's scene and the ray-traced one.
		Dust->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Dust->SetCastShadow(false);
		Dust->SetAffectDistanceFieldLighting(false);
		Dust->SetAffectDynamicIndirectLighting(false);
		Dust->bVisibleInRayTracing = false;
		Dust->SetVisibility(false);
	}
}

bool UPerihelionMotesPart::Prepare()
{
	if (!Dust || !GetWorld() || !GetWorld()->IsGameWorld())
	{
		return false;
	}

	if (!Material)
	{
		Lights = UTexture2D::CreateTransient(StageMoteLayout::MoteLightTexels, StageMoteLayout::MoteLights, PF_A32B32G32R32F);
		Lights->SRGB = false;
		Lights->Filter = TF_Nearest;
		Lights->UpdateResource();
		Material = Dust->CreateDynamicMaterialInstance(0);
		Material->SetTextureParameterValue(Motes::LightsParameter, Lights);
	}

	return true;
}

void UPerihelionMotesPart::ShowFrame(const FShowFrame& Frame)
{
	Act = Views::ActFraming(Frame.Show);
	Seconds = Frame.Show.Clock.Seconds;
}

void UPerihelionMotesPart::ShowLight(const FShowFrame& /*Frame*/, const UPerihelionFrameLight& Light, UPerihelionLightReach& Reach)
{
	Shown = &Light;

	if (Prepare())
	{
		Material->SetTextureParameterValue(RigLights::ReachesParameter, &Reach.Texture());
	}
}

void UPerihelionMotesPart::ShowBefore(const FVector& Camera, const FVector& Looking)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Motes);

	if (!Shown || !Prepare())
	{
		return;
	}

	Motes::FMoteLights Crossing(Motes::MiddleBefore(Camera, Looking));

	if (MotesShown.GetValueOnGameThread() != 0)
	{
		Cross(*Shown, Crossing);
	}

	const bool bIsLit = Crossing.Num() > 0;

	if (Dust->IsVisible() != bIsLit)
	{
		Dust->SetVisibility(bIsLit);
	}

	if (!bIsLit)
	{
		return;
	}

	Dust->SetRelativeTransform(StageSpace::Transform(FTransform(FQuat::Identity, Crossing.Middle(), FVector(StageMoteLayout::MoteBlock))));
	Material->SetVectorParameterValue(Motes::MiddleParameter, FLinearColor(Crossing.Middle()));
	Material->SetVectorParameterValue(Motes::CameraSpeedParameter, FLinearColor(SpeedOf(Camera, Act, Seconds)));

	if (UTextureRenderTarget2D* const Images = Shown->Images())
	{
		Material->SetTextureParameterValue(FixtureOptics::ImagesParameter, Images);
	}

	Light(Crossing);
}

void UPerihelionMotesPart::Light(const Motes::FMoteLights& Crossing)
{
	Material->SetScalarParameterValue(Motes::LightCountParameter, static_cast<float>(Crossing.Num()));
	TArray<FVector4f> Texels = Crossing.Texels();

	if (Texels == Lit)
	{
		return;
	}

	Lit = MoveTemp(Texels);
	// The render thread reads the rows after this frame has gone on, so it holds a copy of its own until it has.
	static const FUpdateTextureRegion2D Whole(0, 0, 0, 0, StageMoteLayout::MoteLightTexels, StageMoteLayout::MoteLights);
	const TSharedRef<TArray<FVector4f>> Held = MakeShared<TArray<FVector4f>>(Lit);
	Lights->UpdateTextureRegions(0, 1, &Whole, StageMoteLayout::MoteLightTexels * sizeof(FVector4f), sizeof(FVector4f), reinterpret_cast<uint8*>(Held->GetData()), [Held](uint8*, const FUpdateTextureRegion2D*) {});
}

void UPerihelionMotesPart::TickComponent(const float DeltaTime, const ELevelTick TickType, FActorComponentTickFunction* const ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);

	const APlayerController* const Player = GetWorld()->GetFirstPlayerController();
	const ACineCameraActor* const Camera = Player ? Cast<ACineCameraActor>(Player->GetViewTarget()) : nullptr;

	if (!Camera || !Prepare())
	{
		return;
	}

	const UCineCameraComponent& Lens = *Camera->GetCineCameraComponent();
	constexpr double MillimetresPerMetre = 1000.0;
	const double Aperture = 0.5 * Lens.CurrentFocalLength / Lens.CurrentAperture / MillimetresPerMetre;
	Material->SetVectorParameterValue(Motes::LensParameter, FLinearColor(static_cast<float>(Aperture), static_cast<float>(Lens.CurrentFocusDistance / StageSpace::CentimetresPerMetre), static_cast<float>(ViewCamera::ShutterSeconds)));
	ShowBefore(StageSpace::PlanPosition(Camera->GetActorLocation()), StageSpace::PlanDirection(Camera->GetActorForwardVector()));
}

#include "Smoke/SmokePart.h"

#include "Bench/PartTiming.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/GameViewportClient.h"
#include "Engine/Texture2D.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/VolumeTexture.h"
#include "Engine/World.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"
#include "Misc/App.h"
#include "TextureResource.h"

#include "Light/FrameLight.h"
#include "LightReach.h"
#include "ScreenAtlas.h"
#include "ShowParameters.h"
#include "Smoke/SmokePass.h"
#include "StageAssets.h"
#include "StageHaze.h"
#include "StageSmoke.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * What the smoke machines' smoke says of itself.
	 */
	DEFINE_LOG_CATEGORY_STATIC(LogPerihelionSmoke, Log, All);

	/**
	 * Drawn before the heads' shafts and the lasers, which dim themselves by what of the smoke stands before them.
	 */
	constexpr int32 BeforeTheBeams = -1;

	/**
	 * An asset the Generator wrote; null, without a word in the log, where it has not.
	 */
	template <typename TAsset> TAsset* Written(const FString& Package)
	{
		return LoadObject<TAsset>(nullptr, *StageAssets::ObjectPath(Package), nullptr, LOAD_NoWarn | LOAD_Quiet);
	}

	/**
	 * Fits a target of the smoke's pass to a size; says whether it had another.
	 */
	bool Fit(UTextureRenderTarget2D& Target, const FIntPoint& Size)
	{
		if (Target.SizeX == Size.X && Target.SizeY == Size.Y)
		{
			return false;
		}

		Target.InitAutoFormat(Size.X, Size.Y);
		Target.UpdateResourceImmediate(true);
		return true;
	}
}

UPerihelionSmokePart::UPerihelionSmokePart()
{
	PrimaryComponentTick.bCanEverTick = true;
	PrimaryComponentTick.bTickEvenWhenPaused = true;
}

void UPerihelionSmokePart::Build()
{
	HadSmoke.Reset();
	Collection = ShowParameters::FindCollection();
	Lobes = Written<UVolumeTexture>(StageAssets::TexturePath(StageSmoke::LobesTexture));
	Air = Written<UVolumeTexture>(StageAssets::TexturePath(StageHaze::AirTexture));
	Screens = Written<UTextureRenderTarget2D>(StageAssets::TexturePath(ScreenAtlas::Texture));
	OnLights = Written<UTextureRenderTarget2D>(StageAssets::TexturePath(StageSmoke::OnLightsTarget));
	InView = Written<UTextureRenderTarget2D>(StageAssets::TexturePath(StageSmoke::InViewTarget));
	Seen = Written<UTextureRenderTarget2D>(StageAssets::TexturePath(StageSmoke::SeenTarget));
	Box = NewMeshPiece(TEXT("Smoke"), *this, StageSmoke::Mesh);

	if (!OnLights || !InView || !Seen)
	{
		UE_LOGFMT(LogPerihelionSmoke, Error, "The smoke machines throw no smoke: the Generator has not written {OnLights}, {InView} and {Seen} (npm run unreal:generate).", StageSmoke::OnLightsTarget, StageSmoke::InViewTarget, StageSmoke::SeenTarget);
	}

	if (Box)
	{
		// A medium: it casts no shadow of its own and stays out of
		// the distance fields, Lumen's scene and the ray-traced one.
		Box->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Box->SetCastShadow(false);
		Box->SetAffectDistanceFieldLighting(false);
		Box->SetAffectDynamicIndirectLighting(false);
		Box->bVisibleInRayTracing = false;
		Box->SetTranslucentSortPriority(BeforeTheBeams);
		Box->SetVisibility(false);
	}
}

void UPerihelionSmokePart::BeginPlay()
{
	Super::BeginPlay();

	if (UMaterialInterface* const Material = Box ? Box->GetMaterial(0) : nullptr)
	{
		Material->EnsureIsComplete();
	}
}

void UPerihelionSmokePart::EndPlay(const EEndPlayReason::Type Reason)
{
	Pass.Reset();
	Super::EndPlay(Reason);
}

bool UPerihelionSmokePart::CanDraw() const
{
	const UWorld* const World = GetWorld();

	return OnLights && InView && Seen && FApp::CanEverRender() && World != nullptr && World->IsGameWorld();
}

void UPerihelionSmokePart::Switch(const bool bHasSmoke)
{
	if (HadSmoke == bHasSmoke)
	{
		return;
	}

	HadSmoke = bHasSmoke;

	if (UMaterialParameterCollectionInstance* const Shining = Collection ? GetWorld()->GetParameterCollectionInstance(Collection) : nullptr)
	{
		ShowParameters::SetSmoke(*Shining, bHasSmoke);
	}

	if (Box)
	{
		Box->SetVisibility(bHasSmoke);
	}

	if (!bHasSmoke && Pass)
	{
		StaticCastSharedPtr<SmokeAir::FSmokePass>(Pass)->Take(SmokeAir::FSmokeFrame());
	}
}

void UPerihelionSmokePart::ShowLight(const FShowFrame& Frame, const UPerihelionFrameLight& Light, UPerihelionLightReach& Reach)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Smoke);
	Switch(!Light.Smoke().IsEmpty());

	if (Light.Smoke().IsEmpty() || !CanDraw())
	{
		return;
	}

	if (!Pass)
	{
		HandOver(Reach);
	}

	SmokeAir::FSmokeFrame Hung = SmokeAir::FrameOf(Frame, Light, GetOwner()->GetActorTransform());

	if (Box)
	{
		Box->SetRelativeTransform(StageSpace::Transform(FTransform(FQuat::Identity, Hung.Lists.Bounds.GetCenter(), Hung.Lists.Bounds.GetSize())));
	}

	StaticCastSharedPtr<SmokeAir::FSmokePass>(Pass)->Take(MoveTemp(Hung));
}

void UPerihelionSmokePart::HandOver(UPerihelionLightReach& Reach)
{
	if (!Pass)
	{
		Pass = FSceneViewExtensions::NewExtension<SmokeAir::FSmokePass>(GetWorld());
	}

	StaticCastSharedPtr<SmokeAir::FSmokePass>(Pass)->Take({.Lobes = Lobes,
		.Air = Air,
		.ScreenAtlas = Screens ? Screens->GameThread_GetRenderTargetResource() : nullptr,
		.Reaches = Reach.Texture().GameThread_GetRenderTargetResource(),
		.OnLights = OnLights->GameThread_GetRenderTargetResource(),
		.InView = InView->GameThread_GetRenderTargetResource(),
		.Seen = Seen->GameThread_GetRenderTargetResource()});
}

void UPerihelionSmokePart::TickComponent(const float DeltaTime, const ELevelTick TickType, FActorComponentTickFunction* const ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
	const UGameViewportClient* const Viewport = GetWorld()->GetGameViewport();

	if (!Pass || !Viewport || !CanDraw())
	{
		return;
	}

	FVector2D Window;
	Viewport->GetViewportSize(Window);
	const FIntPoint Size(FMath::Max(FMath::CeilToInt32(Window.X), 1), FMath::Max(FMath::CeilToInt32(Window.Y), 1));
	const bool bHasSeenFit = Fit(*Seen, Size);
	const bool bHasInViewFit = Fit(*InView, FIntPoint(Size.X, 2 * Size.Y));

	if (bHasSeenFit || bHasInViewFit)
	{
		HandOver(*GetOwner()->FindComponentByClass<UPerihelionLightReach>());
	}
}

#include "Smoke/SmokePart.h"

#include "Bench/PartTiming.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/GameViewportClient.h"
#include "Engine/Texture2D.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/VolumeTexture.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"
#include "Misc/App.h"
#include "TextureResource.h"

#include "EffectDevices.h"
#include "JetLights.h"
#include "LightReach.h"
#include "PropsLayout.h"
#include "ScreenLuminance.h"
#include "ShowParameters.h"
#include "Smoke/SmokePass.h"
#include "StageAssets.h"
#include "StageHaze.h"
#include "StageSmoke.h"
#include "StageSpace.h"

/**
 * What the smoke machines' smoke says of itself.
 */
DEFINE_LOG_CATEGORY_STATIC(LogPerihelionSmoke, Log, All);

namespace
{
	using namespace Perihelion;

	/**
	 * Whether the machines' smoke is shown: a switch to see and to measure the stage without it.
	 */
	TAutoConsoleVariable<int32> SmokeShown(TEXT("Perihelion.Smoke.Show"), 1, TEXT("1 shows the smoke machines' smoke and what it does to the light, 0 leaves it out, from the next frame of the show on."));

	/**
	 * Drawn before the heads' shafts and the lasers, which dim themselves by what of the smoke stands before them.
	 */
	constexpr int32 BeforeTheBeams = -1;

	/**
	 * How many rays a group of the pass follows.
	 */
	constexpr int32 RaysPerGroup = 64;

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

	/**
	 * Two counts of texels in one number, as the shaders read them.
	 */
	uint32 Packed(const FIntPoint& Texels)
	{
		return static_cast<uint32>(Texels.X) | static_cast<uint32>(Texels.Y) << 16U;
	}

	/**
	 * A colour's channels as the shaders take them.
	 */
	FVector3f Channels(const FLinearColor& Color)
	{
		return FVector3f(Color.R, Color.G, Color.B);
	}

	/**
	 * The lights that shine on the smoke in a frame: every lit head by its beam, whose rays as they were asked for say
	 * how its image lies, and the flames and fountains, which shine every way.
	 */
	TArray<SmokeAir::FSmokeLight> LightsOf(const FShowFrame& Frame, const TConstArrayView<JetLights::FJetLight> Heads, const TConstArrayView<FLightRays> Asked)
	{
		TMap<uint32, FVector> Rights;

		for (const FLightRays& Rays : Asked)
		{
			Rights.Add(Packed(Rays.Texel), Rays.Across.GetSafeNormal());
		}

		TArray<SmokeAir::FSmokeLight> Lights;
		Lights.Reserve(Heads.Num() + FlameUnitCount + SparkMachineCount);

		for (const JetLights::FJetLight& Head : Heads)
		{
			const uint32 Texel = Packed(RigLights::RaysOf(Head.Beam, FVector::XAxisVector, Head.Head).Texel);
			const FVector* const Right = Rights.Find(Texel);

			if (!Right)
			{
				continue;
			}

			Lights.Add({.Apex = FVector3f(Head.Beam.Apex),
				.TanField = static_cast<float>(Head.Beam.TanHalfAngle),
				.Axis = FVector3f(Head.Beam.Axis),
				.Start = static_cast<float>(Head.Beam.Start),
				.Candelas = Channels(Head.Candelas) * static_cast<float>(Head.Passes),
				.FlatShare = static_cast<float>(Head.FlatShare),
				.Right = FVector3f(*Right),
				.Texel = Texel});
		}

		const TArray<FVector> Units = PropsLayout::PyroJets();

		/**
		 * Adds a light that shines every way from over a flame unit, where it shines at all.
		 */
		const auto Add = [&Lights, &Units](const int32 Unit, const double Up, const double Lumens, const double Kelvin) {
			if (Lumens > 0.0 && Units.IsValidIndex(Unit))
			{
				Lights.Add({.Apex = FVector3f(Units[Unit] + FVector(0.0, Up, 0.0)), .Candelas = Channels(EffectDevices::BlackBodyColor(Kelvin)) * static_cast<float>(Lumens / (4.0 * UE_DOUBLE_PI))});
			}
		};

		for (int32 Unit = 0; Unit < FlameUnitCount; ++Unit)
		{
			const EffectDevices::FFlameBurn Burn = EffectDevices::FlameAt(Frame.Show.Effects.Devices.FlameUnits[Unit]);
			Add(Unit, EffectDevices::FlameUnit.OutletHeightMetres + Burn.MiddleMetres, Burn.LuminousFlux, EffectDevices::FlameUnit.SootKelvin);
			const FSparkMachineState& Fountain = Frame.Show.Effects.Devices.SparkMachines[Unit];
			Add(Unit, EffectDevices::SparkMachine.OutletHeightMetres + EffectDevices::FountainMiddleAt(Fountain), EffectDevices::FountainFluxAt(Fountain), EffectDevices::SparkMachine.BurningKelvin);
		}

		return Lights;
	}

	/**
	 * Whether two machines have thrown the same.
	 */
	bool IsSame(const FSmokeMachineState& First, const FSmokeMachineState& Second)
	{
		return EffectDevices::IsSameShot(First.Shot, Second.Shot) && EffectDevices::IsSameShot(First.Earlier, Second.Earlier);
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
	Turbulence = Written<UTexture2D>(StageAssets::TexturePath(StageAssets::TurbulenceTexture));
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
		// A medium: it casts no shadow of its own and stays out of the distance fields, Lumen's scene and the
		// ray-traced one.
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
	return OnLights && InView && Seen && FApp::CanEverRender() && GetWorld() && GetWorld()->IsGameWorld();
}

TConstArrayView<SmokePlume::FPuff> UPerihelionSmokePart::SmokeOf(const FShowFrame& Frame)
{
	const TStaticArray<FSmokeMachineState, SmokeMachineCount>& Machines = Frame.Show.Effects.Devices.SmokeMachines;
	bool bIsShown = true;

	for (int32 Place = 0; Place < SmokeMachineCount; ++Place)
	{
		bIsShown &= IsSame(Machines[Place], Shown[Place]);
	}

	if (!bIsShown)
	{
		Shown = Machines;
		Puffs = SmokePlume::SmokeIn(Frame.Show.Effects.Devices);
	}

	return SmokeShown.GetValueOnGameThread() != 0 ? TConstArrayView<SmokePlume::FPuff>(Puffs) : TConstArrayView<SmokePlume::FPuff>();
}

void UPerihelionSmokePart::ShowFrame(const FShowFrame& Frame)
{
	const bool bHasSmoke = !SmokeOf(Frame).IsEmpty();

	if (HadSmoke != bHasSmoke)
	{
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
}

void UPerihelionSmokePart::ShowLight(const FShowFrame& Frame, UPerihelionLightReach& Reach)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Smoke);
	const TConstArrayView<SmokePlume::FPuff> Smoke = SmokeOf(Frame);

	if (Smoke.IsEmpty() || !CanDraw())
	{
		return;
	}

	if (!Pass)
	{
		HandOver(Reach);
	}

	SmokeAir::FSmokeFrame Hung;
	Hung.Lists = SmokeAir::ListsOf(Smoke);

	if (Box)
	{
		Box->SetRelativeTransform(StageSpace::Transform(FTransform(FQuat::Identity, Hung.Lists.Bounds.GetCenter(), Hung.Lists.Bounds.GetSize())));
	}

	// Every part whose light ends somewhere has asked for its rays by now: the stage asks its parts in the order of
	// their names, and the heads' and the lasers' come before the smoke's.
	for (const FLightRays& Light : Reach.Asked())
	{
		for (int32 From = 0; From < Light.Size.X * Light.Size.Y; From += RaysPerGroup)
		{
			Hung.Groups.Emplace(Hung.Rays.Num(), From);
		}

		Hung.Rays.Add({.Start = FVector3f(Light.Start), .Texel = Packed(Light.Texel), .First = FVector3f(Light.First), .Size = Packed(Light.Size), .Across = FVector3f(Light.Across), .Begins = static_cast<float>(Light.Begins), .Up = FVector3f(Light.Up)});
	}

	const TArray<JetLights::FJetLight> Heads = JetLights::LitHeads(Frame);
	const float Haze = static_cast<float>(StageHaze::Share());
	Hung.Lights = LightsOf(Frame, Heads, Reach.Asked());
	Hung.HallNits = JetLights::HallLight(Heads);
	Hung.ShowScalars = ShowParameters::ScalarsOf(Frame.Show);
	Hung.Primary = Frame.Show.Palette.Primary;
	Hung.Secondary = Frame.Show.Palette.Secondary;
	Hung.WhiteNits = ScreenLuminance::LedWall * static_cast<float>(Frame.Show.Screens.WallLevel);
	Hung.HazeDensities = StageHaze::Densities * Haze;
	Hung.BeamExtinction = static_cast<float>(StageHaze::BeamExtinction) * Haze;
	Hung.Seconds = static_cast<float>(Frame.Show.Clock.Seconds);
	Hung.Stage = GetOwner()->GetActorTransform();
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
		.Turbulence = Turbulence,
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

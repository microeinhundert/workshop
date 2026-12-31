#include "Strobes/StrobeFieldPart.h"

#include "Bench/PartTiming.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/TextureLightProfile.h"
#include "HAL/IConsoleManager.h"

#include "Light/LampFaces.h"
#include "LightReach.h"
#include "Stage/ShowAgain.h"
#include "StageAssets.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * How many of the engine's lights stand for a row of the field: one a strobe, or fewer to measure what they cost.
	 */
	TAutoConsoleVariable<int32> LightsPerRow(TEXT("Perihelion.Strobes.LightsPerRow"), StrobeColumnCount, TEXT("How many lights throw the flash of a row of seven strobes: 7, 3 or 1; 0 leaves only their faces lit."), ShowsAgain());

	/**
	 * Whether Lumen gathers the flash, to measure what that costs and to see how late it comes.
	 */
	TAutoConsoleVariable<bool> IsGathered(TEXT("Perihelion.Strobes.Bounce"), false, TEXT("Whether Lumen's scene takes the strobes' light: it gathers over many frames, so a flash comes late in it and hangs on."), ShowsAgain());

	/**
	 * How far a flash reaches, metres: from the roof over the stage to the hall's back wall.
	 */
	constexpr double Reach = 90.0;

	/**
	 * How far before their faces the lights stand, metres: past the rims the faces lie in.
	 */
	constexpr double BeforeFace = 0.02;

	/**
	 * The light under which a zone counts as dark, candela.
	 */
	constexpr float DarkCandelas = 1.0f;

	/**
	 * The widest cone the engine gives a spot light, degrees off its axis, over which the profile spreads the light.
	 */
	constexpr float WidestCone = 80.0f;

	/**
	 * The fan the Generator wrote; null, without a word in the log, where it has not.
	 */
	UTextureLightProfile* FindProfile(const TCHAR* const Name)
	{
		return LoadObject<UTextureLightProfile>(nullptr, *StageAssets::ObjectPath(StageAssets::TexturePath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
	}

	/**
	 * Sets a light up as the flash of a few strobes: movable, in candela, under
	 * MegaLights with ray-traced shadows on what stands in its way and in the haze.
	 */
	void SetUp(USpotLightComponent& Light)
	{
		Light.SetMobility(EComponentMobility::Movable);
		Light.SetIntensityUnits(ELightUnits::Candelas);
		Light.bUseInverseSquaredFalloff = true;
		Light.SetAttenuationRadius(static_cast<float>(Reach * StageSpace::CentimetresPerMetre));
		Light.SetSourceRadius(static_cast<float>(StrobeField::BarDepth / 2.0 * StageSpace::CentimetresPerMetre));
		Light.SetOuterConeAngle(WidestCone);
		Light.SetInnerConeAngle(WidestCone - 1.0f);
		Light.bAllowMegaLights = true;
		Light.MegaLightsShadowMethod = EMegaLightsShadowMethod::RayTracing;
		Light.SetCastShadows(true);
		Light.SetCastVolumetricShadow(true);
		Light.bAffectTranslucentLighting = false;
		Light.SetIndirectLightingIntensity(0.0f);
		Light.SetVisibility(false);
	}
}

void UPerihelionStrobeFieldPart::Build()
{
	Lights.Reset();
	Zones.Reset();
	LaidLightsPerRow = 0;
	FaceData.Init(0.0f, StrobeCount * StrobeField::FaceDataFloats);

	TArray<FTransform> Places;

	for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
	{
		Places.Add(FTransform(StrobeField::PlaceOf(Strobe)));
	}

	Bodies = NewInstancedPiece(TEXT("Strobes"), *this, StageAssets::StrobeMesh, Places);
	Faces = NewInstancedPiece(TEXT("StrobeFaces"), *this, StageAssets::StrobeFaceMesh, Places);

	if (Faces)
	{
		// The light before a face carries its light, so it gives none
		// to the hall itself. It stops others' light as the body does.
		Faces->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Faces->SetNumCustomDataFloats(StrobeField::FaceDataFloats);
		Faces->SetAffectDistanceFieldLighting(false);
		Faces->SetAffectDynamicIndirectLighting(false);
		LampFaces::Place(*Faces);
	}

	GlowData.Init(0.0f, StrobeCount * StrobeField::GlowDataFloats);
	TArray<FTransform> Middles;

	for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
	{
		const FVector Face = StrobeField::FaceOf(Strobe);
		Middles.Add(FTransform(Face));
		const FVector3f Leaves(StageSpace::Position(Face));

		for (int32 Axis = 0; Axis < 3; ++Axis)
		{
			GlowData[Strobe * StrobeField::GlowDataFloats + StrobeField::GlowFaceData + Axis] = Leaves[Axis];
		}
	}

	Glows = NewInstancedPiece(TEXT("StrobeGlows"), *this, StrobeField::GlowMesh, Middles);

	if (Glows)
	{
		// Light in the air: it casts nothing and stands in no light's way.
		Glows->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Glows->SetNumCustomDataFloats(StrobeField::GlowDataFloats);
		Glows->SetCastShadow(false);
		Glows->SetAffectDistanceFieldLighting(false);
		Glows->SetAffectDynamicIndirectLighting(false);
		Glows->bVisibleInRayTracing = false;
		Glows->SetVisibility(false);
	}

	BarProfile = FindProfile(StageAssets::StrobeBarProfile);
	PlateProfile = FindProfile(StageAssets::StrobePlateProfile);

	for (int32 Index = 0; Index < StrobeCount; ++Index)
	{
		USpotLightComponent& Light = NewPiece<USpotLightComponent>(*FString::Printf(TEXT("StrobeLight%02d"), Index), *this);
		SetUp(Light);
		Lights.Add(&Light);
	}
}

void UPerihelionStrobeFieldPart::ShowFrame(const FShowFrame& Frame)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, Strobes);
	using namespace StrobeField;

	bool bIsChanged = false;

	for (int32 Strobe = 0; Faces && Strobe < StrobeCount; ++Strobe)
	{
		const FStrobeState& State = Frame.Strobes[Strobe];
		const FFlux Shown = ShownOf(State);
		const FLinearColor Plates = Shown.Plates * static_cast<float>(1.0 / PlatesLumens);
		float Data[FaceDataFloats] = {};
		Data[FaceBarData] = static_cast<float>(FMath::Square(State.Intensity) * State.Flashed);
		Data[FacePlatesData] = Plates.R;
		Data[FacePlatesData + 1] = Plates.G;
		Data[FacePlatesData + 2] = Plates.B;
		Data[FaceSegmentsData] = static_cast<float>(State.Segments);
		const TArrayView<float> Held = TArrayView<float>(FaceData).Slice(Strobe * FaceDataFloats, FaceDataFloats);

		if (FMemory::Memcmp(Held.GetData(), Data, sizeof(Data)) != 0)
		{
			FMemory::Memcpy(Held.GetData(), Data, sizeof(Data));
			Faces->SetCustomData(Strobe, Held, false);
			bIsChanged = true;
		}
	}

	if (bIsChanged)
	{
		Faces->MarkRenderInstancesDirty();
		ShowGlows(Frame.Strobes);
	}

	ShowZones(Frame.Strobes);
}

void UPerihelionStrobeFieldPart::ShowGlows(const TConstArrayView<FStrobeState> Strobes)
{
	using namespace StrobeField;

	if (!Glows)
	{
		return;
	}

	bool bShines = false;

	for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
	{
		const FIntensity Shown = IntensityOf(Strobes[Strobe]);
		const TArrayView<float> Held = TArrayView<float>(GlowData).Slice(Strobe * GlowDataFloats, GlowDataFloats);
		Held[GlowBarData] = Shown.Bar.R;
		Held[GlowBarData + 1] = Shown.Bar.G;
		Held[GlowBarData + 2] = Shown.Bar.B;
		Held[GlowPlatesData] = Shown.Plates.R;
		Held[GlowPlatesData + 1] = Shown.Plates.G;
		Held[GlowPlatesData + 2] = Shown.Plates.B;
		Glows->SetCustomData(Strobe, Held, false);
		bShines |= Shown.Bar.GetLuminance() + Shown.Plates.GetLuminance() >= DarkCandelas;
	}

	Glows->MarkRenderInstancesDirty();

	if (Glows->IsVisible() != bShines)
	{
		Glows->SetVisibility(bShines);
	}
}

void UPerihelionStrobeFieldPart::ShowZones(const TConstArrayView<FStrobeState> Strobes)
{
	using namespace StrobeField;

	if (const int32 Asked = LightsPerRow.GetValueOnGameThread(); Asked != LaidLightsPerRow)
	{
		LaidLightsPerRow = Asked;
		Zones = Asked > 0 ? ZonesOf(Asked) : TArray<FZone>();

		// The engine lays a source's length, and the way round its profile, along a light's own z: across the hall.
		const FRotator Looks = FRotationMatrix::MakeFromXZ(StageSpace::Direction(Beam()), StageSpace::Direction(FVector::XAxisVector)).Rotator();

		for (int32 Index = 0; Index < Zones.Num() && Index < Lights.Num(); ++Index)
		{
			Lights[Index]->SetRelativeLocationAndRotation(StageSpace::Position(Zones[Index].Middle + BeforeFace * Beam()), Looks);
			Lights[Index]->SetSourceLength(static_cast<float>(FMath::Max(Zones[Index].Length, BarWidth) * StageSpace::CentimetresPerMetre));
		}
	}

	const float Gathered = IsGathered.GetValueOnGameThread() ? 1.0f : 0.0f;

	for (int32 Index = 0; Index < Lights.Num(); ++Index)
	{
		USpotLightComponent& Light = *Lights[Index];
		const FZoneLight Zone = Zones.IsValidIndex(Index) ? LightOf(Zones[Index], Strobes) : FZoneLight();
		const float Candelas = Zone.Candelas.GetLuminance();
		const bool bIsLit = Candelas >= DarkCandelas;

		if (Light.IsVisible() != bIsLit)
		{
			Light.SetVisibility(bIsLit);
		}

		if (!bIsLit)
		{
			continue;
		}

		// A light's colour holds shares: the brightest channel's rides on the intensity.
		const float Brightest = FMath::Max3(Zone.Candelas.R, Zone.Candelas.G, Zone.Candelas.B);
		Light.SetLightColor(Zone.Candelas * (1.0f / Brightest));
		Light.SetIntensity(Brightest);
		Light.SetIESTexture(Zone.bIsBars ? BarProfile : PlateProfile);
		Light.SetIndirectLightingIntensity(Gathered);
	}
}

void UPerihelionStrobeFieldPart::ShowLight(const FShowFrame& Frame, const UPerihelionFrameLight& /*Light*/, UPerihelionLightReach& Reaches)
{
	for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
	{
		const StrobeField::FFlux Shown = StrobeField::ShownOf(Frame.Strobes[Strobe]);

		if (Shown.Bar + Shown.Plates.GetLuminance() > 0.0)
		{
			FLightRays Rays = StrobeField::RaysOf(Strobe);
			Rays.PassedOver = {.Component = Bodies.Get(), .Instance = Strobe};
			Reaches.Ask(Rays);
		}
	}
}

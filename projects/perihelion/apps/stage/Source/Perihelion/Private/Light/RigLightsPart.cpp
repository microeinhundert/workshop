#include "Light/RigLightsPart.h"

#include "Bench/PartTiming.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/Canvas.h"
#include "Engine/StaticMesh.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "Kismet/KismetRenderingLibrary.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Math/Interval.h"
#include "Misc/App.h"
#include "UObject/UObjectIterator.h"

#include "BeamCut.h"
#include "EffectDevices.h"
#include "FixtureColor.h"
#include "FixturePersonality.h"
#include "PlumeBlock.h"
#include "PropsLayout.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "ShowFrame.h"
#include "StageAssets.h"
#include "StageSpace.h"

/**
 * What the rig's light says of itself: what the Generator has not written, and what of the heads' images the atlases
 * have no room for.
 */
DEFINE_LOG_CATEGORY_STATIC(LogPerihelionLight, Log, All);

namespace
{
	using namespace Perihelion;

	/**
	 * Whether the volumetric fog draws the heads' shafts in place of their beams, to measure the one against the other.
	 */
	TAutoConsoleVariable<int32> FogShafts(
		TEXT("Perihelion.RigLights.FogShafts"), 0, TEXT("Draw the heads' shafts in the haze with the engine's volumetric fog instead of their beams: the cheaper design the beams were measured against, coarser by the fog's froxels and blind to gobos."));

	/**
	 * How many of the lit heads nearest the view cast shadows, all of them where negative.
	 */
	TAutoConsoleVariable<int32> ShadowedHeads(TEXT("Perihelion.RigLights.ShadowedHeads"), 16,
		TEXT("How many of the lit heads nearest the view cast ray-traced shadows (and shadow the haze); all of them where negative. MegaLights' frame time holds steady with a few shadowed lights and swings with hundreds."));

	/**
	 * The optical function put into every head over what the show programs (`Showcase`), 0 for none.
	 */
	TAutoConsoleVariable<int32> OpticsShowcase(TEXT("Perihelion.RigLights.Optics"), 0,
		TEXT("For captures and measurements only: puts one optical function into every lit head over what the show programs. 1 a rotating gobo, 2 the static wheel between two gobos, 3 the colour wheel "
			 "split, 4 the iris closed down, 5 the heavy frost, 6 the circular prism over a rotating gobo, 7 the linear prism, 8 the framing blades, 9 the animation wheel, 10 a 10 Hz strobe, 11 the "
			 "focus pulled to 3 m, 12 every head lit with a rotating gobo and the circular prism, 13 every head lit with an open gate (the discs the images are measured against), 14 as 12 with the gobo turned "
			 "to as many angles as the atlas has tiles (every slot of the light function atlas the heads may take), 15 the middle apron head alone, straight up and open, 16 as 15 through a rotating gobo and "
			 "the circular prism (the pair `npm run compare:shafts` measures); 0, the default, the show as programmed."));

	/**
	 * The showcase of one head alone, open, whatever the show plays.
	 */
	constexpr int32 LoneShaftOpen = 15;

	/**
	 * The showcase of the same head through a rotating gobo and the circular prism, to set beside the open one.
	 */
	constexpr int32 LoneShaftThroughImages = 16;

	/**
	 * That head: the apron's middle one, whose beam rises before the dark sides of the hall.
	 */
	constexpr int32 LoneShaftHead = 27;

	/**
	 * Whether the heads' images' atlas is written to a file each time the rig draws into it, to look at.
	 */
	TAutoConsoleVariable<int32> ExportImages(TEXT("Perihelion.RigLights.ExportImages"), 0, TEXT("Writes the heads' images' atlas to Saved/Agent/FixtureImages.hdr each time the rig draws into it, to look at."));

	/**
	 * Puts a showcase's optical function (`Perihelion.RigLights.Optics`) into a head's state as its mechanics would
	 * report it at rest, with fixed angles: the showcase runs no clock of its own, so a held capture shows one frame. A
	 * strobe's clock stands at the show's moment (`ShowSeconds`), as a capture's frozen hold reports it.
	 */
	void Showcase(FFixtureState& State, const int32 Function, const double ShowSeconds, const int32 Index)
	{
		if (Function >= 12)
		{
			State.Dimmer = FMath::Max(State.Dimmer, 1.0);
			State.Shutter = 1.0;
		}

		switch (Function)
		{
			case 1:
				State.RotatingGobo = 3;
				State.RotatingGoboAngle = 30.0;
				break;

			case 2:
				State.StaticGobo = 2.5;
				break;

			case 3:
				State.ColorWheel = 1.5;
				break;

			case 4:
				State.Iris = 0.25;
				break;

			case 5:
				State.HeavyFrost = 1.0;
				break;

			case 6:
			case 12:
			case 14:
				State.RotatingGobo = 2;
				// 14 turns the gobo to one of as many angles as the atlas has tiles: as many images as it holds, each a
				// slot of the engine's light function atlas.
				State.RotatingGoboAngle = Function == 14 ? 360.0 * (Index % FixtureOptics::ImageCount) / FixtureOptics::ImageCount : 30.0;
				State.Prism = EPrism::Circular;
				State.PrismInsertion = 1.0;
				State.PrismAngle = 25.0;
				break;

			case 7:
				State.Prism = EPrism::Linear;
				State.PrismInsertion = 1.0;
				State.PrismAngle = 20.0;
				break;

			case 8:
				State.Framing[0].Insertion = 0.35;
				State.Framing[0].Angle = 15.0;
				State.Framing[3].Insertion = 0.3;
				State.FramingRotation = 20.0;
				break;

			case 9:
				State.AnimationWheel = 1.0;
				State.AnimationWheelAngle = 40.0;
				break;

			case 10:
				State.ShutterMode = EShutterMode::Strobe;
				State.StrobeRate = 10.0;
				State.StrobeSeconds = ShowSeconds;
				break;

			case 11:
				State.FocusDistance = 3.0;
				State.RotatingGobo = 3;
				break;

			case 13:
				State.RotatingGobo = 0;
				State.StaticGobo = 0.0;
				State.AnimationWheel = 0.0;
				State.Prism = EPrism::None;
				State.PrismInsertion = 0.0;
				State.Iris = 1.0;
				State.LightFrost = 0.0;
				State.HeavyFrost = 0.0;
				State.ColorWheel = 0.0;

				for (FFramingBlade& Blade : State.Framing)
				{
					Blade.Insertion = 0.0;
				}

				break;

			case LoneShaftOpen:
			case LoneShaftThroughImages:
				// Whatever the show plays: white, straight up from the middle of the stage's lip, the rest of the rig
				// dark. The narrowest beam is the slowest to take its image's shape, so it shows the most of the shaft
				// near the lens; at a tenth of its light no picture of it clips.
				State = FFixtureState();
				State.Dimmer = Index == LoneShaftHead ? 0.1 : 0.0;
				State.Zoom = Personalities::Profile.NarrowestZoom;

				if (Function == LoneShaftThroughImages)
				{
					State.RotatingGobo = 2;
					State.Prism = EPrism::Circular;
					State.PrismInsertion = 1.0;
				}

				break;

			default:
				break;
		}
	}

	/**
	 * How each group's heads shadow, the one place to choose it. Ray-traced shadows cost least, but the crowd stays out
	 * of ray tracing, so a ray-traced head casts no shadow of the crowd; a group whose light rakes the crowd (the
	 * apron's and the flown front truss's, from the front and above) moves to virtual shadow maps where its crowd
	 * shadows are wanted, which was measured at about 1.2 to 3.8 ms a light.
	 */
	EMegaLightsShadowMethod::Type ShadowMethodFor(const EFixtureGroup Group)
	{
		switch (Group)
		{
			case EFixtureGroup::Apron:
			case EFixtureGroup::RearTruss:
			case EFixtureGroup::Rails:
			case EFixtureGroup::Ladders:
			case EFixtureGroup::BackRow:
			case EFixtureGroup::FlownFront:
			case EFixtureGroup::FlownSecond:
			case EFixtureGroup::FlownThird:
			case EFixtureGroup::FlownRear:
			case EFixtureGroup::GapColumns:
				return EMegaLightsShadowMethod::RayTracing;
		}

		return EMegaLightsShadowMethod::RayTracing;
	}

	/**
	 * The head mesh is modelled with its lens along the plan's +z; a quarter turn about x lays that onto the head's
	 * axis (+y), which the tilt then turns onto the beam.
	 */
	const FQuat LensOntoAxis(FVector::XAxisVector, FMath::DegreesToRadians(-90.0));

	/**
	 * The solo set's spot: the violet of the solo palette, from the solo head straight down onto its deck.
	 */
	const FLinearColor SoloColor = FLinearColor::FromSRGBColor(FColor(0xB0, 0x48, 0xFF));

	/**
	 * The solo spot's zoom, degrees: a soft pool round the solo head's deck.
	 */
	constexpr double SoloZoom = 24.0;

	/**
	 * Sets a light up as a moving head's: movable, in candela, under MegaLights with its group's shadows, reaching
	 * across the hall, its lens as its source.
	 */
	void SetUpHeadLight(USpotLightComponent& Light, const EMegaLightsShadowMethod::Type ShadowMethod)
	{
		Light.SetMobility(EComponentMobility::Movable);
		Light.SetIntensityUnits(ELightUnits::Candelas);
		Light.bUseInverseSquaredFalloff = true;
		Light.SetAttenuationRadius(RigLights::Reach * StageSpace::CentimetresPerMetre);
		Light.SetSourceRadius(Personalities::Profile.LensRadius() * StageSpace::CentimetresPerMetre);
		Light.bAllowMegaLights = true;
		Light.MegaLightsShadowMethod = ShadowMethod;
		// The shaft in the haze is the beam's (`RigLights::BeamMaterial`), integrated at the image's resolution; the
		// fog's froxels would add the same light again, smeared over their cells.
		Light.SetVolumetricScatteringIntensity(0.0f);
		Light.bAffectTranslucentLighting = false;
		Light.CastTranslucentShadows = false;
		Light.SetCastShadows(false);
	}

	/**
	 * A hidden instance: shrunk to nothing where it stands.
	 */
	const FTransform Hidden(FQuat::Identity, FVector::ZeroVector, FVector::ZeroVector);

	/**
	 * The share by which an intensity must change before the rig sets it again: a hundredth, below the step the eye
	 * sees.
	 */
	constexpr double PerceptibleStep = 0.01;

	/**
	 * Whether an intensity differs from another past the step the eye sees, or one of them is dark and the other not.
	 */
	bool IsPerceptiblyOther(const double Now, const double Before)
	{
		return FMath::Abs(Now - Before) > PerceptibleStep * FMath::Max(Now, Before) || (Now == 0.0) != (Before == 0.0);
	}

	/**
	 * The plumes that stand over the CO2 jets in a frame.
	 */
	TArray<PlumeBlock::FPlume> PlumesOf(const FShowFrame& Frame)
	{
		TArray<PlumeBlock::FPlume> Plumes;
		const TArray<FVector> Nozzles = PropsLayout::Co2Nozzles();

		for (int32 Jet = 0; Jet < Nozzles.Num(); ++Jet)
		{
			const FVector Outlet = Nozzles[Jet] + FVector(0.0, EffectDevices::Co2Jet.OutletHeightMetres, 0.0);

			if (const TOptional<PlumeBlock::FPlume> Plume = PlumeBlock::JetPlumeAt(Frame.Show.Effects.Devices.Co2Jets[Jet].Shot, Outlet))
			{
				Plumes.Add(*Plume);
			}
		}

		return Plumes;
	}

	/**
	 * Writes a head's beam into its instance as the beams' mesh and material take it (`RigLights::BeamDataFloats`),
	 * where it changed past what the eye sees; says whether the transform and the data did. The cone runs from the apex
	 * to the beam's end, as wide there as the beam's field; the data is in the world the component stands in.
	 */
	TPair<bool, bool> StoreBeam(
		FTransform& Transform, const TArrayView<float> Data, const FTransform& Component, const RigLights::FHeadLight& Light, const RigLights::FHeadBeam* const Beam, const RigLights::FShownImage& Image, const BeamCut::FBeamCut& Cut, const int32 Head)
	{
		static_assert(RigLights::BeamDataFloats == 24, "A beam is its apex, axis, field's tangent, lens and end distances, intensity, image's right, tile, flat share, focus, frosts, cut and head.");
		constexpr int32 IntensityIndex = 9;

		FTransform Wanted = Hidden;
		float Values[RigLights::BeamDataFloats] = {};

		if (Beam)
		{
			const double Radius = Beam->End * Beam->TanHalfAngle;
			Wanted = StageSpace::Transform(FTransform(FQuat::FindBetweenNormals(FVector::ZAxisVector, Beam->Axis), Beam->Apex, FVector(Radius, Radius, Beam->End)));

			const FVector Apex = Component.TransformPosition(StageSpace::Position(Beam->Apex));
			const FVector Axis = Component.TransformVectorNoScale(StageSpace::Direction(Beam->Axis));
			const FVector ImageRight = Component.TransformVectorNoScale(StageSpace::Direction(Image.Right));
			// A cut that begins and ends in one place would have no way to fall over.
			const double CutEnd = FMath::Max(Cut.To, Cut.From + 0.01);
			const FLinearColor Intensity = Light.Color * static_cast<float>(Light.Candelas);
			const float Written[RigLights::BeamDataFloats] = {static_cast<float>(Apex.X), static_cast<float>(Apex.Y), static_cast<float>(Apex.Z), static_cast<float>(Axis.X), static_cast<float>(Axis.Y), static_cast<float>(Axis.Z),
				static_cast<float>(Beam->TanHalfAngle), static_cast<float>(Beam->Start * StageSpace::CentimetresPerMetre), static_cast<float>(Beam->End * StageSpace::CentimetresPerMetre), Intensity.R, Intensity.G, Intensity.B, static_cast<float>(ImageRight.X),
				static_cast<float>(ImageRight.Y), static_cast<float>(ImageRight.Z), static_cast<float>(Image.Tile), static_cast<float>(Image.FlatShare), static_cast<float>(Image.FocusMetres * StageSpace::CentimetresPerMetre),
				static_cast<float>(Image.FrostShare), static_cast<float>(Image.FrostSpread), static_cast<float>(Cut.From * StageSpace::CentimetresPerMetre), static_cast<float>(CutEnd * StageSpace::CentimetresPerMetre), static_cast<float>(Cut.Passes),
				static_cast<float>(Head)};
			FMemory::Memcpy(Values, Written, sizeof(Values));
		}

		const bool bMoved = !Wanted.Equals(Transform, 0.0);
		// The intensity counts as changed only past what the eye sees; everything else as soon as it differs.
		const FLinearColor Before(Data[IntensityIndex], Data[IntensityIndex + 1], Data[IntensityIndex + 2]);
		const FLinearColor Now(Values[IntensityIndex], Values[IntensityIndex + 1], Values[IntensityIndex + 2]);
		const bool bRelit = FMemory::Memcmp(Data.GetData(), Values, IntensityIndex * sizeof(float)) != 0 || FMemory::Memcmp(&Data[IntensityIndex + 3], &Values[IntensityIndex + 3], (RigLights::BeamDataFloats - IntensityIndex - 3) * sizeof(float)) != 0 ||
							IsPerceptiblyOther(Now.R, Before.R) || IsPerceptiblyOther(Now.G, Before.G) || IsPerceptiblyOther(Now.B, Before.B);

		if (bMoved)
		{
			Transform = Wanted;
		}

		if (bRelit)
		{
			FMemory::Memcpy(Data.GetData(), Values, sizeof(Values));
		}

		return {bMoved, bRelit};
	}

	/**
	 * Writes a head's lens into its instance as the lens glass takes it (`LensLight`), where it changed past what the
	 * eye sees; says whether it did.
	 */
	bool StoreGlow(const TArrayView<float> Data, const RigLights::FLensGlow& Glow)
	{
		static_assert(LensLight::CustomDataCount == 5, "A lens is its scattered light, its beam's half angle and its frost.");
		const float Values[LensLight::CustomDataCount] = {Glow.Scattered.R, Glow.Scattered.G, Glow.Scattered.B, static_cast<float>(Glow.FieldSine), static_cast<float>(Glow.Frost)};
		bool bIsOther = false;

		for (int32 Index = 0; Index < LensLight::CustomDataCount; ++Index)
		{
			bIsOther |= IsPerceptiblyOther(Values[Index], Data[Index]);
		}

		if (bIsOther)
		{
			FMemory::Memcpy(Data.GetData(), Values, sizeof(Values));
		}

		return bIsOther;
	}

	/**
	 * Whether a head's channels are the same as before, so nothing of it needs setting.
	 */
	bool IsSame(const FFixtureState& A, const FFixtureState& B)
	{
		bool bIsSame = A.Pan == B.Pan && A.Tilt == B.Tilt && A.Dimmer == B.Dimmer && A.Shutter == B.Shutter && A.ShutterMode == B.ShutterMode && A.StrobeRate == B.StrobeRate && A.Cyan == B.Cyan && A.Magenta == B.Magenta && A.Yellow == B.Yellow &&
					   A.Cto == B.Cto && A.ColorWheel == B.ColorWheel && A.Zoom == B.Zoom && A.FocusDistance == B.FocusDistance && A.Iris == B.Iris && A.LightFrost == B.LightFrost && A.HeavyFrost == B.HeavyFrost && A.RotatingGobo == B.RotatingGobo &&
					   A.RotatingGoboAngle == B.RotatingGoboAngle && A.StaticGobo == B.StaticGobo && A.AnimationWheel == B.AnimationWheel && A.AnimationWheelAngle == B.AnimationWheelAngle && A.Prism == B.Prism && A.PrismInsertion == B.PrismInsertion &&
					   A.PrismAngle == B.PrismAngle && A.FramingRotation == B.FramingRotation && A.StrobeSeconds == B.StrobeSeconds;

		for (int32 Blade = 0; Blade < 4 && bIsSame; ++Blade)
		{
			bIsSame = A.Framing[Blade].Insertion == B.Framing[Blade].Insertion && A.Framing[Blade].Angle == B.Framing[Blade].Angle;
		}

		return bIsSame;
	}

	/**
	 * The slots of the engine's light function atlas, as many as it takes from `r.LightFunctionAtlas.Size` (2 to 16 a
	 * side, `LightFunctionAtlas.cpp`).
	 */
	int32 LightFunctionAtlasSlots()
	{
		const IConsoleVariable* const Size = IConsoleManager::Get().FindConsoleVariable(TEXT("r.LightFunctionAtlas.Size"));
		return Size ? FMath::Square(FMath::Clamp(Size->GetInt(), 2, 16)) : 0;
	}

	/**
	 * Whether a rail or batten hangs as before.
	 */
	bool IsSame(const FTrussState& A, const FTrussState& B)
	{
		return A.Height == B.Height && A.Tilt == B.Tilt && A.Travel == B.Travel;
	}

	/**
	 * Shines a light as a head's light says, with the intensity it carries to its pool, hiding it when the head is
	 * dark.
	 */
	void Shine(USpotLightComponent& Light, const RigLights::FHeadLight& Head, const double PoolCandelas)
	{
		if (Light.IsVisible() != Head.bIsLit)
		{
			Light.SetVisibility(Head.bIsLit);
		}

		if (!Head.bIsLit)
		{
			return;
		}

		if (IsPerceptiblyOther(PoolCandelas, Light.Intensity))
		{
			Light.SetIntensity(static_cast<float>(PoolCandelas));
		}

		if (Light.LightColor != Head.Color.ToFColor(true))
		{
			Light.SetLightColor(Head.Color);
		}

		if (Light.OuterConeAngle != static_cast<float>(Head.OuterConeDegrees) || Light.InnerConeAngle != static_cast<float>(Head.InnerConeDegrees))
		{
			Light.SetOuterConeAngle(static_cast<float>(Head.OuterConeDegrees));
			Light.SetInnerConeAngle(static_cast<float>(Head.InnerConeDegrees));
		}
	}
}

UInstancedStaticMeshComponent* UPerihelionRigLightsPart::NewHeadsPiece(const FName Name, const FStringView Mesh, const int32 CustomDataFloats, const FTransform& Start)
{
	TArray<FTransform> Starts;
	Starts.Init(Start, FixtureCount);
	UInstancedStaticMeshComponent* const Piece = NewInstancedPiece(Name, *this, Mesh, Starts);

	if (Piece)
	{
		Piece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Piece->SetNumCustomDataFloats(CustomDataFloats);
	}

	return Piece;
}

void UPerihelionRigLightsPart::Build()
{
	Lights.Reset();
	LastStates.Reset();
	bWasIsolated.Reset();

	// What draws the heads' images hangs on the beams and the lights a build makes: play makes it for these ones, not
	// for those of a build before.
	Images = nullptr;
	BeamMaterial = nullptr;
	bTriedImages = false;

	Bases = NewHeadsPiece(TEXT("FixtureBases"), StageAssets::FixtureBaseMesh, 0, FTransform::Identity);
	Yokes = NewHeadsPiece(TEXT("FixtureYokes"), StageAssets::FixtureForkMesh, 0, FTransform::Identity);
	Heads = NewHeadsPiece(TEXT("FixtureHeads"), StageAssets::FixtureBodyMesh, RigLights::LensDataFloats, FTransform::Identity);
	// Every beam starts hidden, as the rig remembers it (`PrepareCaches`), so a head that is dark from the first frame
	// on, whose beam never changes, has none.
	Beams = NewHeadsPiece(TEXT("FixtureBeams"), RigLights::BeamMesh, RigLights::BeamDataFloats, Hidden);

	if (Beams)
	{
		// Light in the air: it casts nothing and stays out of the distance fields, Lumen's scene and the ray-traced
		// one.
		Beams->SetCastShadow(false);
		Beams->SetAffectDistanceFieldLighting(false);
		Beams->SetAffectDynamicIndirectLighting(false);
		Beams->bVisibleInRayTracing = false;
	}

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		USpotLightComponent& Light = NewPiece<USpotLightComponent>(*FString::Printf(TEXT("FixtureLight%03d"), Index), *this);
		SetUpHeadLight(Light, ShadowMethodFor(RigLayout::Fixtures()[Index].Group));
		Lights.Add(&Light);
	}

	// The solo head hangs from its bar pointing down; its spot leaves its lens .27 m below its pivot.
	const FTransform SoloHead = PropsLayout::SoloFixture() * FTransform(PropsLayout::SoloSetOrigin);
	const FVector SoloLens = SoloHead.TransformPosition(FVector(0.0, RigLights::LensDistance, 0.0));
	const FVector SoloBeam = SoloHead.TransformVectorNoScale(FVector::YAxisVector);
	SoloLight = &NewPiece<USpotLightComponent>(TEXT("SoloLight"), *this);
	SetUpHeadLight(*SoloLight, EMegaLightsShadowMethod::RayTracing);
	SoloLight->SetRelativeLocationAndRotation(StageSpace::Position(SoloLens), StageSpace::Direction(SoloBeam).ToOrientationQuat());
	SoloLight->SetCastShadows(true);
	FFixtureState Solo;
	Solo.Dimmer = 1.0;
	Solo.Zoom = SoloZoom;
	const FixtureColor::FFilters SoloFilters = FixtureColor::FiltersFor(SoloColor, Personalities::Profile);
	Solo.Cyan = SoloFilters.Cyan;
	Solo.Magenta = SoloFilters.Magenta;
	Solo.Yellow = SoloFilters.Yellow;
	// The solo spot throws a few metres onto its own deck, so the haze takes next to nothing from it.
	const RigLights::FHeadLight SoloSpot = RigLights::LightFor(Solo);
	Shine(*SoloLight, SoloSpot, SoloSpot.Candelas);
	SoloLight->SetVisibility(false);

	ShowFrame(FShowFrame());
}

RigLights::FShownImage UPerihelionRigLightsPart::ShownImage(const int32 Head) const
{
	return HeadImages.IsValidIndex(Head) ? HeadImages[Head] : RigLights::FShownImage();
}

UTextureRenderTarget2D* UPerihelionRigLightsPart::ShownImages() const
{
	return Images;
}

void UPerihelionRigLightsPart::PrepareCaches()
{
	if (LastStates.Num() == FixtureCount)
	{
		return;
	}

	LastStates.Init(FFixtureState(), FixtureCount);
	LastCarriers.Init(FTrussState(), FixtureCount);
	BaseTransforms.Init(FTransform::Identity, FixtureCount);
	YokeTransforms.Init(FTransform::Identity, FixtureCount);
	HeadTransforms.Init(FTransform::Identity, FixtureCount);
	HeadImages.Init(RigLights::FShownImage(), FixtureCount);
	HeadBeams.Init(RigLights::FHeadBeam(), FixtureCount);
	Tiles = FImageTiles();
	ProjectedTiles.Init(INDEX_NONE, FixtureCount);
	BeamTransforms.Init(Hidden, FixtureCount);
	BeamData.Init(0.0f, FixtureCount * RigLights::BeamDataFloats);
	LensData.Init(0.0f, FixtureCount * RigLights::LensDataFloats);
	NearestLit.Reserve(FixtureCount);
	bWereShadowed.Init(false, FixtureCount);
	bShadowedNow.Init(false, FixtureCount);
	bHasShown = false;
}

void UPerihelionRigLightsPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, RigLights);
	PrepareCaches();

	if (bWasIsolated != Frame.Show.bIsSolo)
	{
		bWasIsolated = Frame.Show.bIsSolo;
		bHasShown = false;

		for (UInstancedStaticMeshComponent* const Piece : {Bases.Get(), Yokes.Get(), Heads.Get()})
		{
			if (Piece)
			{
				Piece->SetVisibility(!Frame.Show.bIsSolo);
			}
		}

		if (Beams)
		{
			Beams->SetVisibility(!Frame.Show.bIsSolo && !bDrawsFogShafts);
		}

		SoloLight->SetVisibility(Frame.Show.bIsSolo);

		if (Frame.Show.bIsSolo)
		{
			for (USpotLightComponent* const Light : Lights)
			{
				Light->SetVisibility(false);
			}
		}
	}

	if (Frame.Show.bIsSolo)
	{
		return;
	}

	const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();
	const bool bDrawsImages = PrepareImages();
	const FFixturePersonality& Profile = Personalities::Profile;
	const int32 Function = OpticsShowcase.GetValueOnGameThread();
	FFixtureState Showcased;

	if (Function != LastShowcase)
	{
		LastShowcase = Function;
		bHasShown = false;
	}

	const TArray<PlumeBlock::FPlume> Plumes = PlumesOf(Frame);
	// The frame after the last fog gives the beams their whole light back.
	const bool bHadPlumes = bShowedPlumes || !Plumes.IsEmpty();
	bShowedPlumes = !Plumes.IsEmpty();

	// The range of heads whose poses, lenses, beams' transforms and beams' data changed, each written as one batch.
	FInt32Interval Turned(FixtureCount, -1);
	FInt32Interval Glowing(FixtureCount, -1);
	FInt32Interval Moved(FixtureCount, -1);
	FInt32Interval Relit(FixtureCount, -1);

	/**
	 * Takes a head into a range, which starts out empty: its first after its last.
	 */
	const auto Widen = [](FInt32Interval& Range, const int32 Index) {
		Range.Min = FMath::Min(Range.Min, Index);
		Range.Max = FMath::Max(Range.Max, Index);
	};

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		const FRigFixture& Fixture = Fixtures[Index];
		const FFixtureState* Programmed = &Frame.Fixtures[Index];

		if (Function != 0)
		{
			Showcased = *Programmed;
			Showcase(Showcased, Function, Frame.Show.Clock.Seconds, Index);
			Programmed = &Showcased;
		}

		const FFixtureState& State = *Programmed;
		const FTrussState* const Carrier = RigLights::CarrierState(Frame, Fixture);
		const FTrussState CarrierNow = Carrier ? *Carrier : FTrussState();
		const bool bCarrierMoved = !IsSame(CarrierNow, LastCarriers[Index]);

		// A jet's fog moves through a beam that stands still, so while there is some every lit head is worked out.
		const bool bIsCrossed = bHadPlumes && RigLights::Output(State) >= RigLights::DarkOutput;

		if (bHasShown && !bCarrierMoved && !bIsCrossed && IsSame(State, LastStates[Index]))
		{
			continue;
		}

		const bool bTurned = !bHasShown || bCarrierMoved || State.Pan != LastStates[Index].Pan || State.Tilt != LastStates[Index].Tilt;
		LastStates[Index] = State;
		LastCarriers[Index] = CarrierNow;

		const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, State, Carrier);

		if (bTurned)
		{
			// The light looks down the beam with its z axis on the gate's top, so its light function's image stands as
			// the head's (`FixtureOptics`); its y axis is the image's right.
			const FMatrix Axes = FRotationMatrix::MakeFromXZ(StageSpace::Direction(Pose.Beam), StageSpace::Direction(Pose.Top));
			BaseTransforms[Index] = StageSpace::Transform(FTransform(Pose.Base, Pose.Pivot));
			YokeTransforms[Index] = StageSpace::Transform(FTransform(Pose.Yoke, Pose.Pivot));
			HeadTransforms[Index] = StageSpace::Transform(FTransform(Pose.Head * LensOntoAxis, Pose.Pivot));
			HeadImages[Index].Right = Pose.Beam ^ Pose.Top;
			Lights[Index]->SetRelativeLocationAndRotation(StageSpace::Position(Pose.Lens), Axes.ToQuat());
			Widen(Turned, Index);
		}

		const double Throw = RigLights::ThrowFor(Pose);
		const double Strobe = FixtureOptics::StrobeLevel(State.ShutterMode, State.StrobeRate, Index, State.StrobeSeconds);
		FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Profile);
		const bool bIsLit = RigLights::Output(State) >= RigLights::DarkOutput;
		int32 Tile = INDEX_NONE;

		if (bIsLit && Image.bIsShaped)
		{
			Tile = Tiles.Take(Index, FixtureOptics::ImageVectors(Image), FixtureOptics::PoolBlurFor(Image, State, Throw, Profile));
			// Past the atlas's last tile the head draws the disc of its gate.
			Image.bIsShaped = Tile != INDEX_NONE;

			if (Tile == INDEX_NONE && !bSaidFull)
			{
				UE_LOGFMT(LogPerihelionLight, Error, "The rig shows more than {Count} images at once: the heads past them draw the disc of their gate.", FixtureOptics::ImageCount);
				bSaidFull = true;
			}
		}
		else
		{
			Tiles.Release(Index);
		}

		const RigLights::FHeadLight Light = RigLights::LightFor(State, Image, Strobe, Throw);
		RigLights::FHeadBeam& Beam = HeadBeams[Index];
		Beam = Light.bIsLit ? RigLights::BeamFor(Pose, Light, Throw) : RigLights::FHeadBeam();
		const BeamCut::FBeamCut Cut = Light.bIsLit ? BeamCut::CutBy(Plumes, Beam) : BeamCut::FBeamCut();
		// The shaft and the pool lose the same light in the jets' fog, so they stay one beam.
		Shine(*Lights[Index], Light, Light.bIsLit ? RigLights::PoolCandelas(Light, Beam) * Cut.Passes : 0.0);

		// From here on the beam is what is drawn: as far as the last of its light runs.
		if (Light.bIsLit)
		{
			Beam.End = RigLights::LastLanding(Beam);
		}

		RigLights::FShownImage& Shown = HeadImages[Index];
		Shown = {.Tile = Tile, .FlatShare = Light.FlatShare, .FocusMetres = State.FocusDistance, .FrostShare = Image.FrostShare, .FrostSpread = Image.FrostBlur / Image.FieldRadius, .Right = Shown.Right};

		if (StoreGlow(TArrayView<float>(LensData).Slice(Index * RigLights::LensDataFloats, RigLights::LensDataFloats), RigLights::GlowFor(State, Image, Light)))
		{
			Widen(Glowing, Index);
		}

		const int32 Projected = bDrawsImages ? Tile : INDEX_NONE;

		if (ProjectedTiles[Index] != Projected)
		{
			Lights[Index]->SetLightFunctionMaterial(Projected == INDEX_NONE ? nullptr : LightFunctions[Projected].Get());
			ProjectedTiles[Index] = Projected;
		}

		if (Beams)
		{
			const TPair<bool, bool> Stored =
				StoreBeam(BeamTransforms[Index], TArrayView<float>(BeamData).Slice(Index * RigLights::BeamDataFloats, RigLights::BeamDataFloats), Beams->GetComponentTransform(), Light, Light.bIsLit ? &Beam : nullptr, Shown, Cut, Index);

			if (Stored.Key)
			{
				Widen(Moved, Index);
			}

			if (Stored.Value)
			{
				Widen(Relit, Index);
			}
		}
	}

	bHasShown = true;

	// One batch per mesh over the range that changed, each render state marked dirty once.
	if (Turned.IsValid())
	{
		const TPair<UInstancedStaticMeshComponent*, const TArray<FTransform>*> Pieces[] = {{Bases.Get(), &BaseTransforms}, {Yokes.Get(), &YokeTransforms}, {Heads.Get(), &HeadTransforms}};

		for (const auto& [Piece, Transforms] : Pieces)
		{
			if (Piece)
			{
				Piece->BatchUpdateInstancesTransforms(Turned.Min, MakeArrayView(*Transforms).Slice(Turned.Min, Turned.Size() + 1), false, true, true);
				Piece->UpdateBounds();
			}
		}
	}

	if (Glowing.IsValid() && Heads)
	{
		Heads->SetCustomData(Glowing.Min, Glowing.Max, MakeArrayView(LensData).Slice(Glowing.Min * RigLights::LensDataFloats, (Glowing.Size() + 1) * RigLights::LensDataFloats), true);
	}

	if (Moved.IsValid() && Beams)
	{
		Beams->BatchUpdateInstancesTransforms(Moved.Min, MakeArrayView(BeamTransforms).Slice(Moved.Min, Moved.Size() + 1), false, !Relit.IsValid(), true);
		Beams->UpdateBounds();
	}

	if (Relit.IsValid() && Beams)
	{
		Beams->SetCustomData(Relit.Min, Relit.Max, MakeArrayView(BeamData).Slice(Relit.Min * RigLights::BeamDataFloats, (Relit.Size() + 1) * RigLights::BeamDataFloats), true);
	}

	GuardLightFunctionSlots();
	ShowTiles();
}

void UPerihelionRigLightsPart::GuardLightFunctionSlots()
{
	// The engine says nothing in the log where a light finds no slot and lights unshaped, a gobo drawn as an open disc:
	// the rig counts its own projected tiles.
	const int32 Projected = Tiles.InUse();
	const int32 Slots = LightFunctionAtlasSlots();

	if (!bSaidSlotsShort && Projected > Slots)
	{
		UE_LOGFMT(LogPerihelionLight, Error, "The light function atlas has {Slots} slots for the heads' {Projected} projected images: the lights past them draw unshaped (r.LightFunctionAtlas.Size).", Slots, Projected);
		bSaidSlotsShort = true;
	}
}

bool UPerihelionRigLightsPart::PrepareImages()
{
	if (Images)
	{
		return true;
	}

	const UWorld* const World = GetWorld();

	if (bTriedImages || !World || !World->IsGameWorld() || !FApp::CanEverRender())
	{
		return false;
	}

	bTriedImages = true;

	/**
	 * A material the Generator wrote; null, without a word in the log, where it has not.
	 */
	const auto Load = [](const TCHAR* Name) {
		return LoadObject<UMaterialInterface>(nullptr, *StageAssets::ObjectPath(StageAssets::MaterialPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
	};
	UMaterialInterface* const ImageParent = Load(FixtureOptics::ImageMaterial);
	UMaterialInterface* const LightFunctionParent = Load(FixtureOptics::LightFunctionMaterial);

	if (!ImageParent || !LightFunctionParent || !Beams)
	{
		UE_LOGFMT(LogPerihelionLight, Warning, "The heads draw no images: the Generator has not written {Image} and {LightFunction}.", FixtureOptics::ImageMaterial, FixtureOptics::LightFunctionMaterial);
		return false;
	}

	// The canvas draws each image once, so what it draws with is ready before the first draw. A capture fails on an
	// error in the log, so none is taken of heads whose images would stay black.
	if (const TValueOrError<void, FString> Ready = CanvasMips::MakeReady(*ImageParent); Ready.HasError())
	{
		UE_LOGFMT(LogPerihelionLight, Error, "The heads' images stay black where they read {Textures}, still compiling as the rig draws them.", Ready.GetError());
	}

	// The atlas: half floats, so a filter's shares keep their steps, with mips the shaft and the pools read blurred.
	UTextureRenderTarget2D* const Atlas = NewObject<UTextureRenderTarget2D>(this);
	Atlas->RenderTargetFormat = RTF_RGBA16f;
	Atlas->ClearColor = FLinearColor::Black;
	Atlas->bAutoGenerateMips = true;
	Atlas->MipsSamplerFilter = TF_Trilinear;
	Atlas->AddressX = TA_Clamp;
	Atlas->AddressY = TA_Clamp;
	Atlas->InitAutoFormat(FixtureOptics::ImageAtlasTiles * FixtureOptics::ImageTileTexels, FixtureOptics::ImageAtlasTiles * FixtureOptics::ImageTileTexels);
	Atlas->UpdateResourceImmediate(true);
	Images = Atlas;

	ImageMaterials.Reset(FixtureOptics::ImageCount);
	LightFunctions.Reset(FixtureOptics::ImageCount);

	for (int32 Tile = 0; Tile < FixtureOptics::ImageCount; ++Tile)
	{
		ImageMaterials.Add(UMaterialInstanceDynamic::Create(ImageParent, this));
		UMaterialInstanceDynamic* const Projection = UMaterialInstanceDynamic::Create(LightFunctionParent, this);
		Projection->SetTextureParameterValue(FixtureOptics::ImagesParameter, Atlas);
		Projection->SetScalarParameterValue(FixtureOptics::TileParameter, static_cast<float>(Tile));
		LightFunctions.Add(Projection);
	}

	BeamMaterial = Beams->CreateDynamicMaterialInstance(0);
	BeamMaterial->SetTextureParameterValue(FixtureOptics::ImagesParameter, Atlas);

	// Every head draws its image again, now that there is an atlas to draw it into.
	bHasShown = false;
	Tiles = FImageTiles();
	return true;
}

void UPerihelionRigLightsPart::ShowLight(const Perihelion::FShowFrame& /*Frame*/, UPerihelionLightReach& Reach)
{
	if (BeamMaterial)
	{
		BeamMaterial->SetTextureParameterValue(RigLights::ReachesParameter, &Reach.Texture());
	}

	for (int32 Index = 0; Index < HeadBeams.Num(); ++Index)
	{
		// A dark head's beam has no width.
		if (HeadBeams[Index].TanHalfAngle > 0.0)
		{
			FLightRays Rays = RigLights::RaysOf(HeadBeams[Index], HeadImages[Index].Right, Index);
			Rays.PassedOver = {.Component = Heads, .Instance = Index};
			Reach.Ask(Rays);
		}
	}
}

void UPerihelionRigLightsPart::ShowTiles()
{
	if (Images)
	{
		for (TConstSetBitIterator<> Reblurred(Tiles.Reblurred()); Reblurred; ++Reblurred)
		{
			const FixtureOptics::FPoolBlur& Blur = Tiles.BlurOf(Reblurred.GetIndex());
			LightFunctions[Reblurred.GetIndex()]->SetVectorParameterValue(FixtureOptics::PoolBlurParameter, FLinearColor(Blur.Defocus, Blur.FrostShare, Blur.FrostSpread));
		}

		if (Tiles.Redrawn().Contains(true))
		{
			DrawTiles();
		}
	}

	Tiles.Settle();
}

void UPerihelionRigLightsPart::DrawTiles()
{
	CanvasMips::Draw(*this, *Images, ImageMips, [this](UCanvas& Canvas, const FVector2D&) {
		for (TConstSetBitIterator<> Redrawn(Tiles.Redrawn()); Redrawn; ++Redrawn)
		{
			const int32 Tile = Redrawn.GetIndex();
			UMaterialInstanceDynamic& Drawn = *ImageMaterials[Tile];
			const TConstArrayView<const TCHAR*> Names = FixtureOptics::ImageVectorNames();

			for (int32 Vector = 0; Vector < Names.Num(); ++Vector)
			{
				Drawn.SetVectorParameterValue(Names[Vector], Tiles.VectorsOf(Tile)[Vector]);
			}

			const int32 Column = Tile % FixtureOptics::ImageAtlasTiles;
			const int32 Row = Tile / FixtureOptics::ImageAtlasTiles;
			const FVector2D Corner(static_cast<double>(Column), static_cast<double>(Row));
			Canvas.K2_DrawMaterial(&Drawn, Corner * FixtureOptics::ImageTileTexels, FVector2D(FixtureOptics::ImageTileTexels), FVector2D::ZeroVector, FVector2D::UnitVector);
		}
	});

	if (ExportImages.GetValueOnGameThread() != 0)
	{
		UE_LOGFMT(LogPerihelionLight, Display, "The rig drew {Count} images and writes its atlas to Saved/Agent/FixtureImages.", Tiles.Redrawn().CountSetBits());
		UKismetRenderingLibrary::ExportRenderTarget(this, Images, FPaths::ProjectSavedDir() / TEXT("Agent"), TEXT("FixtureImages.hdr"));
	}
}

UPerihelionRigLightsPart::UPerihelionRigLightsPart()
{
	PrimaryComponentTick.bCanEverTick = true;
}

void UPerihelionRigLightsPart::TickComponent(const float DeltaTime, const ELevelTick TickType, FActorComponentTickFunction* const ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);

	if (Lights.Num() != FixtureCount || bWasIsolated.Get(false))
	{
		return;
	}

	DrawShafts();
	CastShadowsNearView();

	// The mips once more in a frame after the atlas's draw, which a frozen moment draws once.
	if (Images)
	{
		CanvasMips::BuildDue(*Images, ImageMips);
	}
}

void UPerihelionRigLightsPart::DrawShafts()
{
	const bool bFogShafts = FogShafts.GetValueOnGameThread() != 0;

	if (bFogShafts == bDrawsFogShafts)
	{
		return;
	}

	bDrawsFogShafts = bFogShafts;

	if (Beams)
	{
		Beams->SetVisibility(!bFogShafts);
	}

	for (USpotLightComponent* const Light : Lights)
	{
		Light->SetVolumetricScatteringIntensity(bFogShafts ? 1.0f : 0.0f);
		Light->bCastVolumetricShadow = bFogShafts;
		Light->MarkRenderStateDirty();
	}
}

void UPerihelionRigLightsPart::BeginPlay()
{
	Super::BeginPlay();

	for (TObjectIterator<USpotLightComponent> Other; Other; ++Other)
	{
		if (Other->GetOwner() != GetOwner() && Other->GetWorld() == GetWorld() && Other->IsVisible())
		{
			UE_LOGFMT(LogPerihelionLight, Display, "The rig takes the place of {Owner}'s spot light.", GetNameSafe(Other->GetOwner()));
			Other->SetVisibility(false);
		}
	}
}

void UPerihelionRigLightsPart::CastShadowsNearView()
{
	const int32 Wanted = ShadowedHeads.GetValueOnGameThread();
	const UWorld* const World = GetWorld();
	const APlayerController* const Player = World ? World->GetFirstPlayerController() : nullptr;
	const FVector View = Player && Player->PlayerCameraManager ? Player->PlayerCameraManager->GetCameraLocation() : FVector::ZeroVector;

	NearestLit.Reset();

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		if (Lights[Index]->IsVisible())
		{
			NearestLit.Emplace(FVector::DistSquared(View, Lights[Index]->GetComponentLocation()), Index);
		}
	}

	const int32 Shadowed = Wanted < 0 ? NearestLit.Num() : FMath::Min(Wanted, NearestLit.Num());

	if (Shadowed < NearestLit.Num())
	{
		NearestLit.Sort();
	}

	bShadowedNow.SetRange(0, FixtureCount, false);

	for (int32 Rank = 0; Rank < Shadowed; ++Rank)
	{
		bShadowedNow[NearestLit[Rank].Value] = true;
	}

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		if (bWereShadowed[Index] != bShadowedNow[Index])
		{
			Lights[Index]->SetCastShadows(bShadowedNow[Index]);
			bWereShadowed[Index] = bShadowedNow[Index];
		}
	}
}

#include "Light/RigLightsPart.h"

#include "Bench/PartTiming.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/Canvas.h"
#include "Engine/StaticMesh.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Kismet/KismetRenderingLibrary.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Math/Interval.h"
#include "Misc/App.h"
#include "UObject/UObjectIterator.h"

#include "BeamCut.h"
#include "EffectDevices.h"
#include "FixturePersonality.h"
#include "Motes.h"
#include "PlumeBlock.h"
#include "PropsLayout.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "ShowFrame.h"
#include "Smoke/SmokePart.h"
#include "StageAssets.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * What the rig's light says of itself: what the Generator has not
	 * written, and what of the heads' images the atlases have no room for.
	 */
	DEFINE_LOG_CATEGORY_STATIC(LogPerihelionLight, Log, All);

	/**
	 * Whether the volumetric fog draws the heads' shafts in place of their beams, to measure the one against the other.
	 */
	TAutoConsoleVariable<int32> FogShafts(
		TEXT("Perihelion.RigLights.FogShafts"), 0, TEXT("Draw the heads' shafts in the haze with the engine's volumetric fog instead of their beams: the cheaper design the beams were measured against, coarser by the fog's froxels and blind to gobos."));

	/**
	 * Whether the CO2 jets' fog and the smoke machines' smoke take light out
	 * of the beams that cross them, to set a beam beside one that loses none.
	 */
	TAutoConsoleVariable<int32> FogCuts(
		TEXT("Perihelion.RigLights.FogCuts"), 1, TEXT("1 lets the CO2 jets' fog take its light out of the beams that cross it, in the shaft and in the pool behind it, and the smoke machines' smoke out of the pool, 0 lets every beam pass them whole."));

	/**
	 * The optical function put into every head over what the show programs (`Showcase`), 0 for none.
	 */
	TAutoConsoleVariable<int32> OpticsShowcase(TEXT("Perihelion.RigLights.Optics"), 0,
		TEXT("For captures and measurements only: puts one optical function into every lit head over what the show programs. 1 a rotating gobo, 2 the static wheel between two gobos, 3 the colour wheel "
			 "split, 4 the iris closed down, 5 the heavy frost, 6 the circular prism over a rotating gobo, 7 the linear prism, 8 the framing blades, 9 the animation wheel, 10 a 10 Hz strobe, 11 the "
			 "focus pulled to 3 m, 12 every head lit with a rotating gobo and the circular prism, 13 every head lit with an open gate (the discs the images are measured against), 14 as 12 with the gobo turned "
			 "to as many angles as the atlas has tiles (every slot of the light function atlas the heads may take), 15 the middle apron head alone, straight up and open, 16 as 15 through a rotating gobo and "
			 "the circular prism (the pair `npm run compare:shafts` measures), 17 the same head as a photographer takes one close by: deep amber, a tenth of its light, leaning to house right; 0, the "
			 "default, the show as programmed."));

	/**
	 * Which rows of heads shine, to see which of them lights what.
	 */
	TAutoConsoleVariable<int32> ShownGroups(TEXT("Perihelion.RigLights.Groups"), -1,
		TEXT("For captures and measurements only: which rows of heads shine, the sum of 1 for the apron, 2 the rear truss, 4 the rails, 8 the ladders, 16 the back row, 32, 64, 128 and 256 the flown banks from the front to the rear and 512 the gap columns; "
			 "-1, the default, all of them."));

	/**
	 * The showcase of one head alone, open, whatever the show plays.
	 */
	constexpr int32 LoneShaftOpen = 15;

	/**
	 * The showcase of the same head through a rotating gobo and the circular prism, to set beside the open one.
	 */
	constexpr int32 LoneShaftThroughImages = 16;

	/**
	 * The showcase of the same head as a photographer takes one close by from house left, its beam going up and away.
	 */
	constexpr int32 LoneShaftPhotographed = 17;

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
				// 14 turns the gobo to one of as many angles as the atlas has tiles: as many
				// images as it holds, each a slot of the engine's light function atlas.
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
				State.Flashed = FixtureOptics::FlashIn(State.ShutterMode, State.StrobeRate, Index, ShowSeconds, FixtureOptics::ExposureSeconds).Light;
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
				State.Dimmer = Index == LoneShaftHead ? RigLights::DimmerFor(0.1) : 0.0;
				State.Zoom = Personalities::Profile.NarrowestZoom;

				if (Function == LoneShaftThroughImages)
				{
					State.RotatingGobo = 2;
					State.Prism = EPrism::Circular;
					State.PrismInsertion = 1.0;
				}

				break;

			case LoneShaftPhotographed:
				// As much light as a photographer's exposure of a head at full leaves in a View's.
				State = FFixtureState();
				State.Dimmer = Index == LoneShaftHead ? RigLights::DimmerFor(0.1) : 0.0;
				State.Zoom = Personalities::Profile.NarrowestZoom;
				State.Pan = 90.0;
				State.Tilt = 20.0;
				State.Magenta = 0.85;
				State.Yellow = 1.0;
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
	 * The head mesh is modelled with its lens along the plan's +z; a quarter turn about
	 * x lays that onto the head's axis (+y), which the tilt then turns onto the beam.
	 */
	const FQuat LensOntoAxis(FVector::XAxisVector, FMath::DegreesToRadians(-90.0));

	/**
	 * Sets a light up as a moving head's: movable, in candela, under MegaLights
	 * with its group's shadows, reaching across the hall, its lens as its source.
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
		// No head's light shines through what stands in its way: with every head at
		// it, MegaLights' rays cost half a millisecond a frame more than with a few.
		Light.SetCastShadows(true);
	}

	/**
	 * A hidden instance: shrunk to nothing where it stands.
	 */
	const FTransform Hidden(FQuat::Identity, FVector::ZeroVector, FVector::ZeroVector);

	/**
	 * The share by which an intensity must change before the rig
	 * sets it again: a hundredth, below the step the eye sees.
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
	 * Writes a head's lens into its instance as the lens glass takes it
	 * (`LensLight`), where it changed past what the eye sees; says whether it did.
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
					   A.PrismAngle == B.PrismAngle && A.FramingRotation == B.FramingRotation && A.Flashed == B.Flashed;

		for (int32 Blade = 0; Blade < 4 && bIsSame; ++Blade)
		{
			bIsSame = A.Framing[Blade].Insertion == B.Framing[Blade].Insertion && A.Framing[Blade].Angle == B.Framing[Blade].Angle;
		}

		return bIsSame;
	}

	/**
	 * The slots of the engine's light function atlas, as many as it takes from
	 * `r.LightFunctionAtlas.Size` (2 to 16 a side, `LightFunctionAtlas.cpp`).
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
	 * Shines a light as a head's light says, with the intensity
	 * it carries to its pool, hiding it when the head is dark.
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

	/**
	 * What a head shows in a frame: what the show programs, with an optical function
	 * put over it and dark where its group's bit is not among the groups shown.
	 */
	FFixtureState StateOf(const FShowFrame& Frame, const int32 Head, const int32 Function, const int32 Groups)
	{
		FFixtureState State = Frame.Fixtures[Head];

		if (Function != 0)
		{
			Showcase(State, Function, Frame.Show.Clock.Seconds, Head);
		}

		if ((Groups >> static_cast<int32>(RigLayout::Fixtures()[Head].Group) & 1) == 0)
		{
			State.Dimmer = 0.0;
		}

		return State;
	}

	/**
	 * Takes a head into a range, which starts out empty: its first after its last.
	 */
	void Widen(FInt32Interval& Range, const int32 Head)
	{
		Range.Min = FMath::Min(Range.Min, Head);
		Range.Max = FMath::Max(Range.Max, Head);
	}
}

/**
 * What stands in the air of a frame that takes light out of the beams.
 */
struct UPerihelionRigLightsPart::FAir
{
	/**
	 * The plumes over the CO2 jets.
	 */
	TArray<PlumeBlock::FPlume> Plumes;

	/**
	 * The smoke machines' smoke.
	 */
	TArray<BeamCut::FSmokeCloud> Clouds;
};

/**
 * The heads a frame changed, for each batch the heads' meshes take.
 */
struct UPerihelionRigLightsPart::FChanges
{
	/**
	 * The heads whose poses changed.
	 */
	FInt32Interval Turned = FInt32Interval(FixtureCount, -1);

	/**
	 * Those whose lenses did.
	 */
	FInt32Interval Glowing = FInt32Interval(FixtureCount, -1);

	/**
	 * Those whose beams' transforms did.
	 */
	FInt32Interval Moved = FInt32Interval(FixtureCount, -1);

	/**
	 * Those whose beams' data did.
	 */
	FInt32Interval Relit = FInt32Interval(FixtureCount, -1);
};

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
	// The beams and the lights a build makes draw the shafts as beams: the
	// next tick sets them to the fog's where the console asks for those.
	bDrawsFogShafts = false;

	// What draws the heads' images hangs on the beams and the lights a build
	// makes: play makes it for these ones, not for those of a build before.
	Images = nullptr;
	BeamMaterial = nullptr;
	bTriedImages = false;

	Bases = NewHeadsPiece(TEXT("FixtureBases"), StageAssets::FixtureBaseMesh, 0, FTransform::Identity);
	Yokes = NewHeadsPiece(TEXT("FixtureYokes"), StageAssets::FixtureForkMesh, 0, FTransform::Identity);
	Heads = NewHeadsPiece(TEXT("FixtureHeads"), StageAssets::FixtureBodyMesh, RigLights::LensDataFloats, FTransform::Identity);
	// Every beam starts hidden, as the rig remembers it (`PrepareCaches`), so a head
	// that is dark from the first frame on, whose beam never changes, has none.
	Beams = NewHeadsPiece(TEXT("FixtureBeams"), RigLights::BeamMesh, RigLights::BeamDataFloats, Hidden);

	if (Beams)
	{
		// Light in the air: it casts nothing and stays out of the
		// distance fields, Lumen's scene and the ray-traced one.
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

void UPerihelionRigLightsPart::LightMotes(Motes::FMoteLights& Crossing) const
{
	for (int32 Head = 0; Head < HeadBeams.Num(); ++Head)
	{
		Crossing.Take(HeadBeams[Head], TConstArrayView<float>(BeamData).Slice(Head * RigLights::BeamDataFloats, RigLights::BeamDataFloats));
	}
}

TArray<FVector4f> UPerihelionRigLightsPart::LitBeams() const
{
	constexpr int32 Rows = RigLights::BeamDataFloats / 4;
	TArray<FVector4f> Lit;
	Lit.Reserve(HeadBeams.Num() * Rows);

	for (int32 Head = 0; Head < HeadBeams.Num(); ++Head)
	{
		if (HeadBeams[Head].TanHalfAngle > 0.0)
		{
			FMemory::Memcpy(&Lit[Lit.AddUninitialized(Rows)], &BeamData[Head * RigLights::BeamDataFloats], Rows * sizeof(FVector4f));
		}
	}

	return Lit;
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
	HeadPoses.Init(RigLights::FHeadPose(), FixtureCount);
	HeadImages.Init(RigLights::FShownImage(), FixtureCount);
	HeadBeams.Init(RigLights::FHeadBeam(), FixtureCount);
	Tiles = FImageTiles();
	ProjectedTiles.Init(INDEX_NONE, FixtureCount);
	BeamTransforms.Init(Hidden, FixtureCount);
	BeamData.Init(0.0f, FixtureCount * RigLights::BeamDataFloats);
	LensData.Init(0.0f, FixtureCount * RigLights::LensDataFloats);
	bHasShown = false;
}

void UPerihelionRigLightsPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, RigLights);
	PrepareCaches();

	PrepareImages();

	const int32 Function = OpticsShowcase.GetValueOnGameThread();
	const int32 Groups = ShownGroups.GetValueOnGameThread();

	if (Function != LastShowcase || Groups != LastGroups)
	{
		LastShowcase = Function;
		LastGroups = Groups;
		bHasShown = false;
	}

	FAir Air;

	if (FogCuts.GetValueOnGameThread() != 0)
	{
		UPerihelionSmokePart* const Smoke = GetOwner()->FindComponentByClass<UPerihelionSmokePart>();
		Air.Plumes = PlumesOf(Frame);
		Air.Clouds = Smoke ? BeamCut::CloudsOf(Smoke->SmokeOf(Frame)) : TArray<BeamCut::FSmokeCloud>();
	}

	// The frame after the last fog or smoke gives the beams their whole light back.
	const bool bHasPlumes = !Air.Plumes.IsEmpty() || !Air.Clouds.IsEmpty();
	const bool bHadPlumes = bShowedPlumes || bHasPlumes;
	bShowedPlumes = bHasPlumes;
	FChanges Changes;
	TBitArray<TInlineAllocator<FixtureCount / NumBitsPerDWORD + 1>> bHasChanged(false, FixtureCount);

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		const FRigFixture& Fixture = RigLayout::Fixtures()[Index];
		const FFixtureState State = StateOf(Frame, Index, Function, Groups);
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
		HeadPoses[Index] = RigLights::PoseFor(Fixture, State, Carrier);
		bHasChanged[Index] = true;

		if (bTurned)
		{
			TurnHead(Index);
			Widen(Changes.Turned, Index);
		}

		AskForImage(Index);
	}

	Tiles.Share();
	WarnOfPlainHeads();

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		// A head that stands as it stood may still have lost its tile to another image, or found one at last.
		if (bHasChanged[Index] || HeadImages[Index].Tile != Tiles.TileOf(Index))
		{
			LightHead(Index, Air, Changes);
		}
	}

	bHasShown = true;
	WriteChanges(Changes);
	GuardLightFunctionSlots();
	ShowTiles();
}

void UPerihelionRigLightsPart::TurnHead(const int32 Head)
{
	const RigLights::FHeadPose& Pose = HeadPoses[Head];
	// The light looks down the beam with its z axis on the gate's top, so its light function's image stands as the
	// head's (`FixtureOptics`); its y axis is the image's right.
	const FMatrix Axes = FRotationMatrix::MakeFromXZ(StageSpace::Direction(Pose.Beam), StageSpace::Direction(Pose.Top));
	BaseTransforms[Head] = StageSpace::Transform(FTransform(Pose.Base, Pose.Pivot));
	YokeTransforms[Head] = StageSpace::Transform(FTransform(Pose.Yoke, Pose.Pivot));
	HeadTransforms[Head] = StageSpace::Transform(FTransform(Pose.Head * LensOntoAxis, Pose.Pivot));
	HeadImages[Head].Right = Pose.Beam ^ Pose.Top;
	Lights[Head]->SetRelativeLocationAndRotation(StageSpace::Position(Pose.Lens), Axes.ToQuat());
}

void UPerihelionRigLightsPart::AskForImage(const int32 Head)
{
	const FFixtureState& State = LastStates[Head];
	const FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Personalities::Profile);

	if (RigLights::Output(State) < RigLights::DarkOutput || !Image.bIsShaped)
	{
		Tiles.Release(Head);

		return;
	}

	Tiles.Ask(Head, FixtureOptics::ImageVectors(Image), FixtureOptics::PoolBlurFor(Image, State, RigLights::ThrowFor(HeadPoses[Head]), Personalities::Profile));
}

void UPerihelionRigLightsPart::WarnOfPlainHeads()
{
	const int32 Plain = Tiles.Without();

	if (Plain > 0 && !bHasPlainHeads)
	{
		UE_LOGFMT(
			LogPerihelionLight, Warning, "The heads are asked for more than {Count} different images at once: {Plain} of them draw a plain disc. Fewer different gobos, angles and prisms at once give every head its own.", FixtureOptics::ImageCount, Plain);
	}

	bHasPlainHeads = Plain > 0;
}

int32 UPerihelionRigLightsPart::HeadsWithoutImage() const
{
	return Tiles.Without();
}

void UPerihelionRigLightsPart::LightHead(const int32 Head, const FAir& Air, FChanges& Changes)
{
	const FFixtureState& State = LastStates[Head];
	const RigLights::FHeadPose& Pose = HeadPoses[Head];
	const double Throw = RigLights::ThrowFor(Pose);
	const int32 Tile = Tiles.TileOf(Head);
	FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Personalities::Profile);
	Image.bIsShaped = Tile != INDEX_NONE;
	const RigLights::FHeadLight Light = RigLights::LightFor(State, Image, Throw);
	RigLights::FHeadBeam& Beam = HeadBeams[Head];
	Beam = Light.bIsLit ? RigLights::BeamFor(Pose, Light, Throw) : RigLights::FHeadBeam();
	const BeamCut::FBeamCut Cut = Light.bIsLit ? BeamCut::CutBy(Air.Plumes, Beam) : BeamCut::FBeamCut();
	const double PassesSmoke = Light.bIsLit ? BeamCut::PassesSmoke(Air.Clouds, Beam) : 1.0;
	// The shaft and the pool lose the same light in the jets' fog and in the smoke, so they stay one beam.
	Shine(*Lights[Head], Light, Light.bIsLit ? RigLights::PoolCandelas(Light, Beam) * Cut.Passes * PassesSmoke : 0.0);

	// From here on the beam is what is drawn: as far as the last of its light runs.
	if (Light.bIsLit)
	{
		Beam.End = RigLights::LastLanding(Beam);
	}

	RigLights::FShownImage& Shown = HeadImages[Head];
	Shown = {.Tile = Tile, .FlatShare = Light.FlatShare, .FocusMetres = State.FocusDistance, .FrostShare = Image.FrostShare, .FrostSpread = Image.FrostBlur / Image.FieldRadius, .Right = Shown.Right};

	if (StoreGlow(TArrayView<float>(LensData).Slice(Head * RigLights::LensDataFloats, RigLights::LensDataFloats), RigLights::GlowFor(State, Image, Light)))
	{
		Widen(Changes.Glowing, Head);
	}

	const int32 Projected = Images ? Tile : INDEX_NONE;

	if (ProjectedTiles[Head] != Projected)
	{
		Lights[Head]->SetLightFunctionMaterial(Projected == INDEX_NONE ? nullptr : LightFunctions[Projected].Get());
		ProjectedTiles[Head] = Projected;
	}

	if (!Beams)
	{
		return;
	}

	const TPair<bool, bool> Stored = StoreBeam(BeamTransforms[Head], TArrayView<float>(BeamData).Slice(Head * RigLights::BeamDataFloats, RigLights::BeamDataFloats), Beams->GetComponentTransform(), Light, Light.bIsLit ? &Beam : nullptr, Shown, Cut, Head);

	if (Stored.Key)
	{
		Widen(Changes.Moved, Head);
	}

	if (Stored.Value)
	{
		Widen(Changes.Relit, Head);
	}
}

void UPerihelionRigLightsPart::WriteChanges(const FChanges& Changes)
{
	const FInt32Interval& Turned = Changes.Turned;
	const FInt32Interval& Glowing = Changes.Glowing;
	const FInt32Interval& Moved = Changes.Moved;
	const FInt32Interval& Relit = Changes.Relit;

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
}

void UPerihelionRigLightsPart::GuardLightFunctionSlots()
{
	// The engine says nothing in the log where a light finds no slot and lights
	// unshaped, a gobo drawn as an open disc: the rig counts its own projected tiles.
	const int32 Projected = Tiles.InUse();
	const int32 Slots = LightFunctionAtlasSlots();

	if (!bSaidSlotsShort && Projected > Slots)
	{
		UE_LOGFMT(LogPerihelionLight, Error, "The light function atlas has {Slots} slots for the heads' {Projected} projected images: the lights past them draw unshaped (r.LightFunctionAtlas.Size).", Slots, Projected);
		bSaidSlotsShort = true;
	}
}

void UPerihelionRigLightsPart::PrepareImages()
{
	const UWorld* const World = GetWorld();

	if (bTriedImages || !World || !World->IsGameWorld() || !FApp::CanEverRender())
	{
		return;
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

		return;
	}

	// The canvas draws each image once, so what it draws with is ready before the first draw. A capture fails on an
	// error in the log, so none is taken of heads whose images would stay black.
	if (const TValueOrError<void, FString> Ready = CanvasMips::MakeReady(*ImageParent); Ready.HasError())
	{
		UE_LOGFMT(LogPerihelionLight, Error, "The heads' images stay black where they read {Textures}, still compiling as the rig draws them.", Ready.GetError());
	}

	// A run of the editor's binary makes a material's shaders as it is first drawn, for .4 s at a stretch: the picture
	// would hang as the first head throws an image, and the pools have none until then.
	LightFunctionParent->EnsureIsComplete();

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

	if (Lights.Num() != FixtureCount)
	{
		return;
	}

	DrawShafts();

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

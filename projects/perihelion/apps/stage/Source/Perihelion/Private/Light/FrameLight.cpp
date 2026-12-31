#include "Light/FrameLight.h"

#include "Bench/PartTiming.h"
#include "Engine/TextureRenderTarget2D.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialInstanceDynamic.h"

#include "FixturePersonality.h"
#include "Light/CustomData.h"
#include "Light/HeadImages.h"
#include "Light/PerceptibleStep.h"
#include "PropsLayout.h"
#include "RigLayout.h"
#include "Stage/ShowAgain.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * What the frame's light says of itself: what of the heads' images the atlas has no room for.
	 */
	DEFINE_LOG_CATEGORY_STATIC(LogPerihelionFrameLight, Log, All);

	/**
	 * Whether the CO2 jets' fog and the smoke machines' smoke take light out
	 * of the beams that cross them, to set a beam beside one that loses none.
	 */
	TAutoConsoleVariable<int32> FogCuts(
		TEXT("Perihelion.RigLights.FogCuts"), 1, TEXT("1 lets the CO2 jets' fog take its light out of the beams that cross it, in the shaft and in the pool behind it, and the smoke machines' smoke out of the pool, 0 lets every beam pass them whole."));

	/**
	 * Whether the lasers are drawn: a switch to measure what they cost against the stage without them.
	 */
	int32 bAreLasersShown = 1;

	/**
	 * The switch of `bAreLasersShown`.
	 */
	FAutoConsoleVariableRef LasersShownVariable(TEXT("Perihelion.Lasers.Show"), bAreLasersShown, TEXT("1 draws the lasers, 0 hides them."), ShowsAgain());

	/**
	 * Whether the lasers keep out of the cameras: a switch to measure and
	 * to see what their zones take, against the same light with none.
	 */
	int32 bAreCamerasSpared = 1;

	/**
	 * The console's name for the cameras' switch, which the next frame the lasers show reads.
	 */
	FAutoConsoleVariableRef CameraZonesVariable(TEXT("Perihelion.Lasers.CameraZones"), bAreCamerasSpared, TEXT("1 keeps the lasers out of the views' cameras, 0 lets them through, from the next frame of the show on."));

	/**
	 * A head's beam, in the world the stage stands in, as the beams' mesh and
	 * material take it (`RigLights::BeamDataFloats`); all 0 for a dark head.
	 */
	TStaticArray<float, RigLights::BeamDataFloats> DataOf(const FShownHead& Head, const int32 Index, const BeamCut::FBeamCut& Cut, const FTransform& Stage)
	{
		TStaticArray<float, RigLights::BeamDataFloats> Values(InPlace, 0.0f);

		if (!Head.Light.bIsLit)
		{
			return Values;
		}

		const RigLights::FHeadLight& Light = Head.Light;
		const RigLights::FHeadBeam& Beam = Head.Beam;
		const RigLights::FShownImage& Image = Head.Image;
		CustomData::Write(Values, RigLights::BeamApexData, FVector3f(Stage.TransformPosition(StageSpace::Position(Beam.Apex))));
		CustomData::Write(Values, RigLights::BeamAxisData, FVector3f(Stage.TransformVectorNoScale(StageSpace::Direction(Beam.Axis))));
		Values[RigLights::BeamTanHalfAngleData] = static_cast<float>(Beam.TanHalfAngle);
		Values[RigLights::BeamStartData] = static_cast<float>(Beam.Start * StageSpace::CentimetresPerMetre);
		Values[RigLights::BeamEndData] = static_cast<float>(Beam.End * StageSpace::CentimetresPerMetre);
		CustomData::Write(Values, RigLights::BeamIntensityData, FVector3f(Light.Color * static_cast<float>(Light.Candelas)));
		CustomData::Write(Values, RigLights::BeamImageRightData, FVector3f(Stage.TransformVectorNoScale(StageSpace::Direction(Image.Right))));
		Values[RigLights::BeamTileData] = static_cast<float>(Image.Tile);
		Values[RigLights::BeamFlatShareData] = static_cast<float>(Image.FlatShare);
		Values[RigLights::BeamFocusData] = static_cast<float>(Image.FocusMetres * StageSpace::CentimetresPerMetre);
		Values[RigLights::BeamFrostShareData] = static_cast<float>(Image.FrostShare);
		Values[RigLights::BeamFrostSpreadData] = static_cast<float>(Image.FrostSpread);
		Values[RigLights::BeamCutFromData] = static_cast<float>(Cut.From * StageSpace::CentimetresPerMetre);
		// A cut that begins and ends in one place would have no way to fall over.
		Values[RigLights::BeamCutToData] = static_cast<float>(FMath::Max(Cut.To, Cut.From + 0.01) * StageSpace::CentimetresPerMetre);
		Values[RigLights::BeamCutPassesData] = static_cast<float>(Cut.Passes);
		Values[RigLights::BeamHeadData] = static_cast<float>(Index);

		return Values;
	}

	/**
	 * Keeps a beam's numbers where they changed past what the eye sees; says whether they did.
	 */
	bool Store(const TArrayView<float> Data, const TStaticArray<float, RigLights::BeamDataFloats>& Values)
	{
		bool bIsOther = false;

		for (int32 Index = 0; Index < RigLights::BeamDataFloats; ++Index)
		{
			// The intensity counts as changed only past what the eye sees; everything else as soon as it differs.
			const bool bIsIntensity = Index >= RigLights::BeamIntensityData && Index < RigLights::BeamIntensityData + 3;
			bIsOther |= bIsIntensity ? IsPerceptiblyOther(Values[Index], Data[Index]) : Values[Index] != Data[Index];
		}

		if (bIsOther)
		{
			FMemory::Memcpy(Data.GetData(), Values.GetData(), Data.NumBytes());
		}

		return bIsOther;
	}

	/**
	 * A stretch of light with its rays as its instance's custom data in
	 * the world the stage stands in (`LaserBeams::InstanceDataFloats`).
	 */
	TStaticArray<float, LaserBeams::InstanceDataFloats> DataOf(const LaserBeams::FBeamLine& Line, const FLightRays& Rays, const FTransform& Stage)
	{
		const FVector From = Stage.TransformVectorNoScale(StageSpace::Direction(Line.FromEnd - Line.Start)) * StageSpace::CentimetresPerMetre;
		const FVector To = Stage.TransformVectorNoScale(StageSpace::Direction(Line.ToEnd - Line.Start)) * StageSpace::CentimetresPerMetre;

		TStaticArray<float, LaserBeams::InstanceDataFloats> Data(InPlace, 0.0f);
		CustomData::Write(Data, LaserBeams::ApertureData, FVector3f(Stage.TransformPosition(StageSpace::Position(Line.Start))));
		CustomData::Write(Data, LaserBeams::FromData, FVector3f(From.GetSafeNormal()));
		CustomData::Write(Data, LaserBeams::ToData, FVector3f(To.GetSafeNormal()));
		Data[LaserBeams::FromReachData] = static_cast<float>(From.Size());
		Data[LaserBeams::ToReachData] = static_cast<float>(To.Size());
		CustomData::Write(Data, LaserBeams::FluxData, FVector3f(Line.Flux));
		Data[LaserBeams::FirstPointData] = static_cast<float>(Line.FirstPoint);
		Data[LaserBeams::LastPointData] = static_cast<float>(Line.LastPoint);
		Data[LaserBeams::RunData] = static_cast<float>(Rays.Texel.X);
		Data[LaserBeams::RunData + 1] = static_cast<float>(Rays.Texel.Y);
		return Data;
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
}

UPerihelionFrameLight::UPerihelionFrameLight()
{
	PrimaryComponentTick.bCanEverTick = true;
}

void UPerihelionFrameLight::TickComponent(const float DeltaTime, const ELevelTick TickType, FActorComponentTickFunction* const ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);

	if (Drawn)
	{
		Drawn->BuildMips();
	}
}

void UPerihelionFrameLight::WorkOut(const FShowFrame& Frame, const FTransform& Stage)
{
	CSV_SCOPED_TIMING_STAT(PerihelionParts, FrameLight);
	++Frames;
	PrepareCaches();
	PrepareImages();
	WorkOutAir(Frame);
	WorkOutHeads(Frame, Stage);
	WorkOutLasers(Frame, Stage);
	Hall = JetLights::HallLight(LitOnes) + JetLights::RoofLight(Frame);
}

UTextureRenderTarget2D* UPerihelionFrameLight::Images() const
{
	return Drawn ? &Drawn->Atlas() : nullptr;
}

UMaterialInterface* UPerihelionFrameLight::ProjectionOf(const int32 Head) const
{
	const int32 Tile = Shown[Head].Image.Tile;

	return Drawn && Tile != INDEX_NONE ? &Drawn->Projection(Tile) : nullptr;
}

void UPerihelionFrameLight::PrepareCaches()
{
	if (Shown.IsEmpty())
	{
		Shown.SetNum(FixtureCount);
		Beams.Init(0.0f, FixtureCount * RigLights::BeamDataFloats);
		LitOnes.Reserve(FixtureCount);
		Lines.Reserve(MostLaserLines);
		LineRays.Reserve(MostLaserLines);
		LineData.Reserve(MostLaserLines * LaserBeams::InstanceDataFloats);
	}
}

void UPerihelionFrameLight::PrepareImages()
{
	if (bTriedImages || !UPerihelionHeadImages::CanDraw(*this))
	{
		return;
	}

	bTriedImages = true;
	Drawn = UPerihelionHeadImages::MakeFor(*this);

	if (Drawn)
	{
		// Every head draws its image again, now that there is an atlas to draw it into.
		bHasShown = false;
		Tiles = FImageTiles();
	}
}

void UPerihelionFrameLight::WorkOutAir(const FShowFrame& Frame)
{
	static const TArray<FVector> Outlets = PropsLayout::Co2Outlets();

	for (int32 Jet = 0; Jet < JetCount; ++Jet)
	{
		JetPlumes[Jet] = PlumeBlock::JetPlumeAt(Frame.Show.Effects.Devices.Co2Jets[Jet].Shot, Outlets[Jet]);
	}

	Puffs = Air.Of(Frame);
}

void UPerihelionFrameLight::WorkOutHeads(const FShowFrame& Frame, const FTransform& Stage)
{
	const HeadShowcase::FChoice Asked = HeadShowcase::Asked();

	if (Asked != Showcase)
	{
		Showcase = Asked;
		bHasShown = false;
	}

	TArray<PlumeBlock::FPlume> Fog;
	TArray<BeamCut::FSmokeCloud> Clouds;

	if (FogCuts.GetValueOnGameThread() != 0)
	{
		for (const TOptional<PlumeBlock::FPlume>& Plume : JetPlumes)
		{
			if (Plume)
			{
				Fog.Add(*Plume);
			}
		}

		Clouds = BeamCut::CloudsOf(Puffs);
	}

	// The frame after the last fog or smoke gives the beams their whole light back.
	const bool bHasCuts = !Fog.IsEmpty() || !Clouds.IsEmpty();
	const bool bAreBeamsCut = bHadCuts || bHasCuts;
	bHadCuts = bHasCuts;
	TBitArray<TInlineAllocator<FixtureCount / NumBitsPerDWORD + 1>> bHasChanged(false, FixtureCount);

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		const FRigFixture& Fixture = RigLayout::Fixtures()[Index];
		FShownHead& Head = Shown[Index];
		const FFixtureState State = HeadShowcase::StateOf(Frame, Index, Showcase);
		const FTrussState Carrier = RigLayout::CarrierState(Frame, Fixture.Carrier);
		const bool bHasCarrierMoved = Carrier != Head.Carrier;

		// A jet's fog moves through a beam that stands still, so while there is some every lit head is worked out.
		const bool bIsCrossed = bAreBeamsCut && RigLights::Output(State) >= RigLights::DarkOutput;

		if (bHasShown && !bHasCarrierMoved && !bIsCrossed && IsSame(State, Head.State))
		{
			continue;
		}

		if (!bHasShown || bHasCarrierMoved || State.Pan != Head.State.Pan || State.Tilt != Head.State.Tilt)
		{
			Head.Pose = RigLights::PoseFor(Fixture, State, Carrier);
			Head.Posed = Frames;
		}

		Head.State = State;
		Head.Carrier = Carrier;
		bHasChanged[Index] = true;
		AskForImage(Index);
	}

	Tiles.Share();
	WarnOfPlainHeads();
	bool bIsAnyRelit = false;

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		// A head that stands as it stood may still have lost its tile to another image, or found one at last.
		if (bHasChanged[Index] || Shown[Index].Image.Tile != Tiles.TileOf(Index))
		{
			LightHead(Index, Fog, Clouds, Stage);
			bIsAnyRelit = true;
		}
	}

	bHasShown = true;

	if (bIsAnyRelit)
	{
		GatherLit();
	}

	if (Drawn)
	{
		Drawn->Draw(Tiles);
	}

	Tiles.Settle();
}

void UPerihelionFrameLight::AskForImage(const int32 Head)
{
	const FFixtureState& State = Shown[Head].State;
	const FixtureOptics::FHeadImage Train = FixtureOptics::ImageFor(State, Personalities::Profile);

	if (RigLights::Output(State) < RigLights::DarkOutput || !Train.bIsShaped)
	{
		Tiles.Release(Head);

		return;
	}

	Tiles.Ask(Head, FixtureOptics::ImageVectors(Train), FixtureOptics::PoolBlurFor(Train, State, RigLights::ThrowFor(Shown[Head].Pose), Personalities::Profile));
}

void UPerihelionFrameLight::WarnOfPlainHeads()
{
	const int32 Plain = Tiles.Without();

	if (Plain > 0 && !bHadPlainHeads)
	{
		UE_LOGFMT(
			LogPerihelionFrameLight, Warning, "The heads are asked for more than {Count} different images at once: {Plain} of them draw a plain disc. Fewer different gobos, angles and prisms at once give every head its own.", FixtureOptics::ImageCount, Plain);
	}

	bHadPlainHeads = Plain > 0;
}

void UPerihelionFrameLight::LightHead(const int32 Index, const TConstArrayView<PlumeBlock::FPlume> Fog, const TConstArrayView<BeamCut::FSmokeCloud> Clouds, const FTransform& Stage)
{
	FShownHead& Head = Shown[Index];
	const double Throw = RigLights::ThrowFor(Head.Pose);
	const int32 Tile = Tiles.TileOf(Index);
	Head.Lit = Frames;
	Head.Train = FixtureOptics::ImageFor(Head.State, Personalities::Profile);
	Head.Train.bIsShaped = Tile != INDEX_NONE;
	Head.Light = RigLights::LightFor(Head.State, Head.Train, Throw);
	Head.Image = {.Tile = Tile, .FlatShare = Head.Light.FlatShare, .FocusMetres = Head.State.FocusDistance, .FrostShare = Head.Train.FrostShare, .FrostSpread = Head.Train.FrostBlur / Head.Train.FieldRadius, .Right = Head.Pose.Beam ^ Head.Pose.Top};
	Head.Beam = RigLights::FHeadBeam();
	Head.PoolCandelas = 0.0;
	Head.Rays = FLightRays();
	BeamCut::FBeamCut Cut;

	if (Head.Light.bIsLit)
	{
		Head.Beam = RigLights::BeamFor(Head.Pose, Head.Light, Throw);
		Cut = BeamCut::CutBy(Fog, Head.Beam);
		// The shaft and the pool lose the same light in the jets' fog and in the smoke, so they stay one beam.
		Head.PoolCandelas = RigLights::PoolCandelas(Head.Light, Head.Beam) * Cut.Passes * BeamCut::PassesSmoke(Clouds, Head.Beam);
		// From here on the beam is what is drawn: as far as the last of its light runs.
		Head.Beam.End = RigLights::LastLanding(Head.Beam);
		Head.Rays = RigLights::RaysOf(Head.Beam, Head.Image.Right, Index);
	}

	if (Store(MakeArrayView(Beams).Slice(Index * RigLights::BeamDataFloats, RigLights::BeamDataFloats), DataOf(Head, Index, Cut, Stage)))
	{
		Head.Relit = Frames;
	}
}

void UPerihelionFrameLight::GatherLit()
{
	LitOnes.Reset();

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		const FShownHead& Head = Shown[Index];

		if (Head.Light.bIsLit && Head.Light.Candelas > 0.0)
		{
			LitOnes.Add({
				.Beam = Head.Beam,
				.FlatShare = Head.Light.FlatShare,
				.Candelas = Head.Light.Color * static_cast<float>(Head.Light.Candelas),
				.Lumens = Head.Light.Color * static_cast<float>(Head.Light.Lumens),
				.Passes = Head.Train.bIsShaped ? RigLights::PassedShare(Head.Train) : 1.0,
				.Head = Index,
				.Image = Head.Image,
			});
		}
	}
}

void UPerihelionFrameLight::WorkOutLasers(const FShowFrame& Frame, const FTransform& Stage)
{
	Lines.Reset();
	LineRays.Reset();
	LineData.Reset();

	if (bAreLasersShown == 0)
	{
		return;
	}

	LaserBeams::LinesOf(Frame, bAreCamerasSpared != 0 ? TConstArrayView<FVector>(Frame.Cameras) : TConstArrayView<FVector>(), Lines);
	Lines.SetNum(FMath::Min(Lines.Num(), MostLaserLines), EAllowShrinking::No);

	for (int32 Index = 0; Index < Lines.Num(); ++Index)
	{
		const FLightRays& Rays = LineRays.Add_GetRef(LaserBeams::RaysOf(Lines[Index], Index));
		LineData.Append(DataOf(Lines[Index], Rays, Stage));
	}
}

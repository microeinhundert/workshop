#include "Misc/AutomationTest.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/Engine.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Materials/Material.h"
#include "StaticMeshResources.h"

#include "BeamCut.h"
#include "FixtureAim.h"
#include "FixtureColor.h"
#include "FixturePersonality.h"
#include "LaserBeams.h"
#include "LensLight.h"
#include "Light/CustomData.h"
#include "Light/RigLightsPart.h"
#include "LightReach.h"
#include "PerihelionStage.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "Score.h"
#include "Stage/Desk.h"
#include "StageHaze.h"
#include "StagePart.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The light each moving head throws: worked out from its channels, then as the
 * stage's spot lights, beams, lenses and yokes show it. The second half builds the
 * stage from the meshes `npm run unreal:generate` saved: it runs after a generate.
 */
BEGIN_DEFINE_SPEC(FRigLightsSpec, "Perihelion.RigLights", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A millimetre in Unreal's centimetres.
 */
static constexpr double Millimetre = 0.1;

/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage, built from the Generator's meshes.
 */
APerihelionStage* Stage = nullptr;

/**
 * One of the stage's components by its name.
 */
template <typename TComponent> TComponent* Find(const FString& Name) const
{
	return FindObjectFast<TComponent>(Stage, FName(*Name));
}

/**
 * Hands a frame to every part, as the stage's tick does.
 */
void Show(const Perihelion::FShowFrame& Frame) const
{
	for (UPerihelionStagePart* const Part : TInlineComponentArray<UPerihelionStagePart*>(Stage))
	{
		Part->ShowFrame(Frame);
	}
}

/**
 * The angle between two directions, degrees.
 */
static double DegreesBetween(const FVector& A, const FVector& B)
{
	return FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(A.GetSafeNormal().Dot(B.GetSafeNormal()), -1.0, 1.0)));
}

/**
 * A head's state with the given output and zoom, in a fixed colour.
 */
static Perihelion::FFixtureState Head(const double Dimmer, const double Shutter, const double Zoom)
{
	Perihelion::FFixtureState State;
	State.Dimmer = Dimmer;
	State.Shutter = Shutter;
	State.Zoom = Zoom;
	const Perihelion::FixtureColor::FFilters Flags = Perihelion::FixtureColor::FiltersFor(FLinearColor(0.2f, 0.5f, 1.0f), Perihelion::Personalities::Profile);
	State.Cyan = Flags.Cyan;
	State.Magenta = Flags.Magenta;
	State.Yellow = Flags.Yellow;
	return State;
}

/**
 * How many faces of a mesh a ray from a point meets on the side the renderer draws, in the mesh's own frame.
 */
static int32 FacesSeen(const UStaticMesh& Mesh, const FVector& Eye, const FVector& Way)
{
	const FStaticMeshLODResources& Drawn = Mesh.GetRenderData()->LODResources[0];
	const FIndexArrayView Corners = Drawn.IndexBuffer.GetArrayView();
	int32 Faces = 0;

	for (int32 First = 0; First < Corners.Num(); First += 3)
	{
		const FVector A(Drawn.VertexBuffers.PositionVertexBuffer.VertexPosition(Corners[First]));
		const FVector B(Drawn.VertexBuffers.PositionVertexBuffer.VertexPosition(Corners[First + 1]));
		const FVector C(Drawn.VertexBuffers.PositionVertexBuffer.VertexPosition(Corners[First + 2]));
		// The engine draws a triangle where its corners run clockwise as seen, which this normal faces.
		const FVector Normal = (C - A) ^ (B - A);
		FVector Met;
		FVector MetNormal;

		if (Normal.Dot(Way) < 0.0 && FMath::SegmentTriangleIntersection(Eye, Eye + 1000.0 * Way, A, B, C, Met, MetNormal))
		{
			++Faces;
		}
	}

	return Faces;
}

/**
 * A head that shows a share of its light, as the desk plays its flash.
 */
static Perihelion::FFixtureState FlashedBy(Perihelion::FFixtureState State, const double Share)
{
	State.Flashed = Share;

	return State;
}

/**
 * A head's light with its strobe open, landing where it is focused.
 */
static Perihelion::RigLights::FHeadLight OpenLight(const Perihelion::FFixtureState& State)
{
	return Perihelion::RigLights::LightFor(State, Perihelion::FixtureOptics::ImageFor(State, Perihelion::Personalities::Profile), State.FocusDistance);
}

/**
 * A head's light as a frame designs it, where it stands: its image, its strobe on its own clock and its throw.
 */
static Perihelion::RigLights::FHeadLight Design(const Perihelion::FShowFrame& Frame, const int32 Index)
{
	using namespace Perihelion;

	const FRigFixture& Fixture = RigLayout::Fixtures()[Index];
	const FFixtureState& State = Frame.Fixtures[Index];
	const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, State, RigLayout::CarrierState(Frame, Fixture.Carrier));
	const FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Personalities::Profile);
	return RigLights::LightFor(State, Image, RigLights::ThrowFor(Pose));
}

/**
 * How many of the rig's head lights there are and hold a condition.
 */
int32 CountLights(const TFunctionRef<bool(const USpotLightComponent& Light)>& Holds) const
{
	int32 Count = 0;

	for (int32 Index = 0; Index < Perihelion::FixtureCount; ++Index)
	{
		const USpotLightComponent* const Light = Find<USpotLightComponent>(FString::Printf(TEXT("FixtureLight%03d"), Index));
		Count += Light != nullptr && Holds(*Light) ? 1 : 0;
	}

	return Count;
}

/**
 * The show at a busy moment with every head open and white but the
 * apron's, which all carry one gobo, each in focus where it lands.
 */
static Perihelion::FShowFrame ApronGoboFrame()
{
	using namespace Perihelion;

	FShowFrame Frame = Score::FrameAt(41.75);

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		FFixtureState& State = Frame.Fixtures[Index];
		State.Dimmer = 1.0;
		State.Shutter = 1.0;
		State.RotatingGobo = Index < FixtureGroupSizes[0] ? 2 : 0;
		State.RotatingGoboAngle = 30.0;
		State.StaticGobo = 0.0;
		State.AnimationWheel = 0.0;
		State.Prism = EPrism::None;
		State.ColorWheel = 0.0;
		const FRigFixture& Fixture = RigLayout::Fixtures()[Index];
		State.FocusDistance = RigLights::ThrowFor(RigLights::PoseFor(Fixture, State, RigLayout::CarrierState(Frame, Fixture.Carrier)));

		for (FFramingBlade& Blade : State.Framing)
		{
			Blade.Insertion = 0.0;
		}
	}

	return Frame;
}

/**
 * Tests that the apron's heads read one tile of the images' atlas, and the first head past them, which is open, none.
 */
void TestApronShares(const UInstancedStaticMeshComponent& Beams)
{
	/**
	 * The tile a head's beam reads from its instance's data, -1 for none.
	 */
	const auto TileOf = [&Beams](const int32 Index) {
		return FMath::RoundToInt32(Beams.PerInstanceSMCustomData[Index * Perihelion::RigLights::BeamDataFloats + Perihelion::RigLights::BeamTileData]);
	};

	TestTrue(FString::Printf(TEXT("The first apron head's tile, %d"), TileOf(0)), TileOf(0) >= 0);

	for (int32 Index = 1; Index < Perihelion::FixtureGroupSizes[0]; ++Index)
	{
		TestEqual(FString::Printf(TEXT("Apron head %d's tile"), Index), TileOf(Index), TileOf(0));
	}

	TestEqual(TEXT("An open head's tile"), TileOf(Perihelion::FixtureGroupSizes[0]), -1);
}

/**
 * Tests an open white head's intensity at a zoom, degrees, against
 * the published one, candela, through the whole optical train.
 */
void TestOpenWhite(const double Zoom, const double Published)
{
	Perihelion::FFixtureState Open;
	Open.Dimmer = 1.0;
	Open.Shutter = 1.0;
	Open.Zoom = Zoom;
	const Perihelion::RigLights::FHeadLight Light = OpenLight(Open);
	const FString At = FString::Printf(TEXT("Open white at %.0f degrees"), Zoom);

	TestFalse(At + TEXT(" draws a disc"), Light.bIsShaped);
	TestEqual(At + TEXT(", candela"), Light.Candelas, Published, Published * 0.01);
}

/**
 * Tests every head's beam against the design of a frame: a lit head's instance with its
 * light's colour and intensity from its apex to where it lands, a dark head's hidden.
 */
void TestBeamsDraw(const Perihelion::FShowFrame& Frame, const UInstancedStaticMeshComponent& Beams)
{
	using namespace Perihelion;

	int32 Lit = 0;
	int32 Dark = 0;

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		const RigLights::FHeadLight Light = Design(Frame, Index);
		FTransform Instance;
		Beams.GetInstanceTransform(Index, Instance, true);

		if (!Light.bIsLit)
		{
			Dark += TestTrue(FString::Printf(TEXT("Head %d's dark beam is hidden"), Index), Instance.GetScale3D().IsNearlyZero()) ? 1 : 0;
			continue;
		}

		const FRigFixture& Fixture = RigLayout::Fixtures()[Index];
		const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, Frame.Fixtures[Index], RigLayout::CarrierState(Frame, Fixture.Carrier));
		const RigLights::FHeadBeam Beam = RigLights::BeamFor(Pose, Light);
		const TConstArrayView<float> Data = TConstArrayView<float>(Beams.PerInstanceSMCustomData).Slice(Index * RigLights::BeamDataFloats, RigLights::BeamDataFloats);
		const FLinearColor Intensity = (Light.Color * static_cast<float>(Light.Candelas)).CopyWithNewOpacity(1.0f);
		const FVector Apex = Beams.GetComponentTransform().TransformPosition(StageSpace::Position(Beam.Apex));

		const bool bIsBright = TestTrue(FString::Printf(TEXT("Head %d's beam's intensity"), Index), FLinearColor(CustomData::Read(Data, RigLights::BeamIntensityData)).Equals(Intensity, static_cast<float>(Light.Candelas) * 1e-5f));
		const bool bIsPlaced = TestTrue(FString::Printf(TEXT("Head %d's beam's apex"), Index), FVector(CustomData::Read(Data, RigLights::BeamApexData)).Equals(Apex, Millimetre));
		const bool bIsLong = TestEqual(FString::Printf(TEXT("Head %d's beam's end, centimetres"), Index), static_cast<double>(Data[RigLights::BeamEndData]), RigLights::LastLanding(Beam) * StageSpace::CentimetresPerMetre, 0.5);
		Lit += bIsBright && bIsPlaced && bIsLong ? 1 : 0;
	}

	AddInfo(FString::Printf(TEXT("%d beams drawn, %d hidden"), Lit, Dark));
	TestTrue(TEXT("Some beams drawn"), Lit > 0);
}

/**
 * A light's brightest band: 0 for none. The engine's own `FLinearColor::GetMax`
 * counts the opacity, which is 1 for black, so it never says that a light is dark.
 */
static float BrightestBand(const FLinearColor& Light)
{
	return FMath::Max3(Light.R, Light.G, Light.B);
}

/**
 * Tests every head's lens against the design of a frame: a lit head's
 * with its light's colour and more than none, a dark head's all zero.
 */
void TestLensesGlow(const Perihelion::FShowFrame& Frame, const UInstancedStaticMeshComponent& Heads)
{
	using namespace Perihelion;

	int32 Glowing = 0;
	int32 Lit = 0;

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		const RigLights::FHeadLight Light = Design(Frame, Index);
		const float* const Data = &Heads.PerInstanceSMCustomData[Index * RigLights::LensDataFloats];
		const FLinearColor Scattered(Data[LensLight::ScatteredIndex], Data[LensLight::ScatteredIndex + 1], Data[LensLight::ScatteredIndex + 2]);
		const bool bIsLit = Light.bIsLit && Light.Candelas > 0.0;
		Lit += bIsLit ? 1 : 0;
		const float Brightest = BrightestBand(Scattered);
		Glowing += Brightest > 0.0f ? 1 : 0;
		TestEqual(FString::Printf(TEXT("Head %d's lens glows"), Index), Brightest > 0.0f, bIsLit);

		// Every head of the score's own cues is open, so its glow has its light's hue.
		const FLinearColor Hue = bIsLit ? Light.Color / BrightestBand(Light.Color) - Scattered / Brightest : FLinearColor::Black;
		TestTrue(FString::Printf(TEXT("Head %d's lens has its beam's hue"), Index), FMath::Max3(FMath::Abs(Hue.R), FMath::Abs(Hue.G), FMath::Abs(Hue.B)) < 0.02f);
	}

	TestEqual(TEXT("Lenses that glow"), Glowing, Lit);
	TestTrue(TEXT("Some do"), Glowing > 0);
}

/**
 * Tests some heads of every group against the design of a frame:
 * each at its fixture's pivot, its lens looking along its beam.
 */
void TestHeadsTurn(const Perihelion::FShowFrame& Frame, const UInstancedStaticMeshComponent& Heads)
{
	using namespace Perihelion;

	for (const int32 Index : {0, 70, 130, 200, 300, FixtureCount - 1})
	{
		const FRigFixture& Fixture = RigLayout::Fixtures()[Index];
		const FFixtureState& State = Frame.Fixtures[Index];
		const FTrussState Carrier = RigLayout::CarrierState(Frame, Fixture.Carrier);
		FTransform Actual;
		Heads.GetInstanceTransform(Index, Actual, true);

		// The head is modelled with its lens looking along the plan's +z; its pivot is the fixture's.
		const FVector Lens = Actual.TransformVectorNoScale(StageSpace::Direction(FVector(0.0, 0.0, 1.0)));
		const FVector Aim = StageSpace::Direction(FixtureAim::Direction(Fixture.Mounting, Carrier.Tilt, {State.Pan, State.Tilt}));

		TestTrue(FString::Printf(TEXT("Head %d's lens %.3f degrees off its beam"), Index, DegreesBetween(Lens, Aim)), DegreesBetween(Lens, Aim) <= 0.1);
		TestTrue(FString::Printf(TEXT("Head %d at its pivot"), Index), Actual.GetLocation().Equals(StageSpace::Position(RigLights::PoseFor(Fixture, State, Carrier).Pivot), Millimetre));
	}
}

/**
 * Tests every head's light against the design of a frame: where it stands and aims, and how it shines.
 */
void TestLightsShow(const double Seconds)
{
	using namespace Perihelion;

	const FShowFrame Frame = Score::FrameAt(Seconds);
	const TArray<BeamCut::FSmokeCloud> Smoke = BeamCut::CloudsOf(SmokePlume::SmokeIn(Frame.Show.Effects.Devices));
	Show(Frame);

	int32 Lit = 0;
	int32 Wrong = 0;

	/**
	 * Counts an expectation that does not hold.
	 */
	const auto Count = [&Wrong](const bool bHolds) {
		Wrong += bHolds ? 0 : 1;
	};

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		const FRigFixture& Fixture = RigLayout::Fixtures()[Index];
		const FFixtureState& State = Frame.Fixtures[Index];
		const USpotLightComponent* const Light = Find<USpotLightComponent>(FString::Printf(TEXT("FixtureLight%03d"), Index));

		if (!TestNotNull(FString::Printf(TEXT("Head %d's light"), Index), Light))
		{
			return;
		}

		const RigLights::FHeadLight Designed = Design(Frame, Index);
		const FString At = FString::Printf(TEXT("At %.2f s, head %d"), Seconds, Index);

		if (!Designed.bIsLit)
		{
			Count(TestFalse(At + TEXT(" is dark and hidden"), Light->IsVisible()));
			continue;
		}

		++Lit;
		const FTrussState Carrier = RigLayout::CarrierState(Frame, Fixture.Carrier);
		const FVector Aim = StageSpace::Direction(FixtureAim::Direction(Fixture.Mounting, Carrier.Tilt, {State.Pan, State.Tilt}));
		const double Off = DegreesBetween(Light->GetForwardVector(), Aim);
		const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, State, Carrier);
		const FVector Lens = StageSpace::Position(Pose.Lens);
		const RigLights::FHeadBeam Beam = RigLights::BeamFor(Pose, Designed);
		// The smoke machines' smoke in its way takes its share of the pool.
		const double Pool = RigLights::PoolCandelas(Designed, Beam) * BeamCut::PassesSmoke(Smoke, Beam);

		Count(TestTrue(At + TEXT(" shines"), Light->IsVisible()));
		Count(TestTrue(FString::Printf(TEXT("%s aims %.3f degrees off its channels"), *At, Off), Off <= 0.1));
		Count(TestTrue(At + TEXT(" leaves its lens"), Light->GetComponentLocation().Equals(Lens, Millimetre)));
		// The rig sets an intensity again only past a hundredth of it, the step the eye sees.
		Count(TestEqual(At + TEXT("'s intensity at its pool, candela"), static_cast<double>(Light->Intensity), Pool, FMath::Max(Pool * 0.01, 1e-3)));
		Count(TestEqual(At + TEXT("'s outer cone"), static_cast<double>(Light->OuterConeAngle), Designed.OuterConeDegrees, 1e-3));
		// A light keeps its colour as 8-bit sRGB: within one step of it.
		const FColor Color = Designed.Color.ToFColor(true);
		const bool bIsColor = FMath::Abs(Light->LightColor.R - Color.R) <= 1 && FMath::Abs(Light->LightColor.G - Color.G) <= 1 && FMath::Abs(Light->LightColor.B - Color.B) <= 1;
		Count(TestTrue(FString::Printf(TEXT("%s's colour %s, designed %s"), *At, *Light->LightColor.ToString(), *Color.ToString()), bIsColor));

		if (Wrong > 8)
		{
			return;
		}
	}

	AddInfo(FString::Printf(TEXT("At %.2f s %d heads shine"), Seconds, Lit));
	TestTrue(FString::Printf(TEXT("At %.2f s some heads shine"), Seconds), Lit > 0);
}

/**
 * Tests that the showcase of one head lights the apron's middle head alone, that it
 * is off by default, and that the rig shines as the score sets it before and after.
 */
void TestShowcaseOfOne(IConsoleVariable& Optics)
{
	TestEqual(TEXT("The variable's default"), Optics.GetInt(), 0);
	TestLightsShow(41.75);

	for (const int32 Showcase : {15, 16, 17})
	{
		Optics.Set(Showcase, ECVF_SetByCode);
		Show(Perihelion::Score::FrameAt(41.75));
		const int32 Lit = CountLights([](const USpotLightComponent& Light) {
			return Light.IsVisible();
		});
		TestEqual(FString::Printf(TEXT("Heads lit in showcase %d"), Showcase), Lit, 1);
		TestTrue(FString::Printf(TEXT("The apron's middle head is that one in showcase %d"), Showcase), Find<USpotLightComponent>(TEXT("FixtureLight027"))->IsVisible());
	}

	Optics.Set(0, ECVF_SetByCode);
	TestLightsShow(41.75);
}

/**
 * Tests that the switch of the rows leaves the apron's lit heads
 * alone and puts every other row out, and gives the show back whole.
 */
void TestRowsAlone(IConsoleVariable& Groups)
{
	TestEqual(TEXT("The variable's default"), Groups.GetInt(), -1);

	Groups.Set(1, ECVF_SetByCode);
	Show(Perihelion::Score::FrameAt(6.1));
	int32 OfApron = 0;
	int32 OfOthers = 0;

	for (int32 Index = 0; Index < Perihelion::FixtureCount; ++Index)
	{
		if (Find<USpotLightComponent>(*FString::Printf(TEXT("FixtureLight%03d"), Index))->IsVisible())
		{
			++(Perihelion::RigLayout::Fixtures()[Index].Group == Perihelion::EFixtureGroup::Apron ? OfApron : OfOthers);
		}
	}

	TestTrue(FString::Printf(TEXT("%d of the apron's heads shine"), OfApron), OfApron > 0);
	TestEqual(TEXT("Heads of the other rows that shine"), OfOthers, 0);

	Groups.Set(-1, ECVF_SetByCode);
	TestLightsShow(6.1);
}

/**
 * The show at a busy moment with the rows at both ends of the rig
 * held dark at the desk: every head that lights stands between them.
 */
static Perihelion::FShowFrame OuterRowsDarkFrame()
{
	using namespace Perihelion;

	FPerihelionFixtures Dark;

	for (int32 Index = 0; Index < FixtureCount; ++Index)
	{
		const EFixtureGroup Group = RigLayout::Fixtures()[Index].Group;

		if (Group == EFixtureGroup::Apron || Group == EFixtureGroup::GapColumns)
		{
			FPerihelionFixture& Head = Dark.Fixtures.AddDefaulted_GetRef();
			Head.Id = Index;
			Head.Parameters.Dimmer = FPerihelionNumbers::Hard(0.0);
		}
	}

	FPerihelionTransport Held;
	Held.Seconds = 41.75;
	Held.bIsPlaying = false;
	FDesk Desk;
	Desk.SetFixtures(Dark);
	Desk.SetTransport(Held);
	return Desk.Frame();
}

/**
 * What the design says of one head: its light, its lens's glow, its pose and its beam.
 */
void DescribeHead();

/**
 * What the rig's part makes of a frame: its lights, beams and lenses on the stage.
 */
void DescribeRig();

END_DEFINE_SPEC(FRigLightsSpec)

void FRigLightsSpec::Define()
{
	DescribeHead();
	DescribeRig();
}

void FRigLightsSpec::DescribeHead()
{
	using namespace Perihelion;

	Describe(TEXT("LightFor"), [this]() {
		It(TEXT("throws the flagship profile's published intensity at both ends of its zoom"), [this]() {
			// Robe's photometric report of the FORTE: 115,000 lx at 5 m at 5 degrees, 2,520 lx at 5 m at 55 degrees.
			TestEqual(TEXT("Candela at full, 5 degrees"), RigLights::FullCandelas(5.0), 2875000.0, 28750.0);
			TestEqual(TEXT("Candela at full, 55 degrees"), RigLights::FullCandelas(55.0), 63000.0, 630.0);

			// The shutter cuts the light by its opening.
			TestEqual(TEXT("Candela with the shutter half open"), OpenLight(Head(1.0, 0.5, 5.0)).Candelas, 1437500.0, 14375.0);
		});

		It(TEXT("passes an open white head's full published intensity through its optical train at both ends of its zoom"), [this]() {
			TestOpenWhite(5.0, 2875000.0);
			TestOpenWhite(55.0, 63000.0);
		});

		It(TEXT("concentrates more light the narrower its zoom, passing four fifths of its widest flux a third of the way up its range"), [this]() {
			/**
			 * The solid angle of a beam with a zoom in degrees, steradians.
			 */
			const auto SolidAngle = [](const double Zoom) {
				return 2.0 * UE_DOUBLE_PI * (1.0 - FMath::Cos(FMath::DegreesToRadians(Zoom / 2.0)));
			};
			const double WidestFlux = RigLights::FullCandelas(55.0) * SolidAngle(55.0);
			const double ThirdZoom = 5.0 + 50.0 / 3.0;
			const double ThirdShare = RigLights::FullCandelas(ThirdZoom) * SolidAngle(ThirdZoom) / WidestFlux;
			TestTrue(FString::Printf(TEXT("Flux a third up the range, %.3f of the widest's"), ThirdShare), ThirdShare > 0.75 && ThirdShare < 0.85);

			for (int32 Zoom = 6; Zoom <= 55; ++Zoom)
			{
				TestTrue(FString::Printf(TEXT("%d degrees is dimmer on its axis than %d"), Zoom, Zoom - 1), RigLights::FullCandelas(Zoom) < RigLights::FullCandelas(Zoom - 1));
			}
		});

		It(TEXT("draws zooms beyond its optics' range at the range's ends"), [this]() {
			TestEqual(TEXT("2 degrees draws as 5"), OpenLight(Head(1.0, 1.0, 2.0)).OuterConeDegrees, 2.5, 1e-9);
			TestEqual(TEXT("2 degrees shines as 5"), RigLights::FullCandelas(2.0), RigLights::FullCandelas(5.0), 1.0);
			TestEqual(TEXT("70 degrees draws as 55"), OpenLight(Head(1.0, 1.0, 70.0)).OuterConeDegrees, 27.5, 1e-9);
		});

		It(TEXT("draws a cone of half the zoom with a flat field over four fifths of its radius in the gate"), [this]() {
			const RigLights::FHeadLight Light = OpenLight(Head(1.0, 1.0, 6.0));
			TestEqual(TEXT("Outer half angle"), Light.OuterConeDegrees, 3.0, 1e-9);
			// The gate's radius maps to the tangent of the angle, so four fifths
			// of it stand at the angle whose tangent is four fifths of the edge's.
			TestEqual(TEXT("Inner half angle"), Light.InnerConeDegrees, FMath::RadiansToDegrees(FMath::Atan(0.8 * FMath::Tan(FMath::DegreesToRadians(3.0)))), 1e-9);
			TestEqual(TEXT("Flat share"), Light.FlatShare, 0.8, 1e-9);
		});

		It(TEXT("keeps the head's colour"), [this]() {
			const RigLights::FHeadLight Light = OpenLight(Head(0.5, 1.0, 6.0));
			TestTrue(TEXT("Colour"), Light.Color.Equals(FLinearColor(0.2f, 0.5f, 1.0f), 1.0f / 255.0f));
		});

		It(TEXT("dims by the square law, so a fade leaves the dark and comes back to it without a step"), [this]() {
			for (const TPair<double, double>& Faded : {TPair<double, double>(1.0, 1.0), TPair<double, double>(0.5, 0.25), TPair<double, double>(0.1, 0.01), TPair<double, double>(0.02, 0.0004)})
			{
				const RigLights::FHeadLight Light = OpenLight(Head(Faded.Key, 1.0, 5.0));
				TestTrue(FString::Printf(TEXT("Dimmer at %.2f shines"), Faded.Key), Light.bIsLit);
				TestEqual(FString::Printf(TEXT("Its share of full light at %.2f"), Faded.Key), Light.Candelas / 2875000.0, Faded.Value, Faded.Value * 0.01);
			}

			TestEqual(TEXT("The dimmer for a quarter of the light"), RigLights::DimmerFor(0.25), 0.5, 1e-9);
		});

		It(TEXT("leaves a head dark under a hundredth of its dimmer"), [this]() {
			TestFalse(TEXT("Dimmer at 0.9 percent"), OpenLight(Head(0.009, 1.0, 6.0)).bIsLit);
			TestFalse(TEXT("Dimmer at 0"), OpenLight(Head(0.0, 1.0, 6.0)).bIsLit);
			TestFalse(TEXT("Shutter closed"), OpenLight(Head(1.0, 0.0, 6.0)).bIsLit);
		});

		It(TEXT("dims a strobing head by its strobe's level, but keeps it lit"), [this]() {
			const FFixtureState State = Head(1.0, 1.0, 6.0);
			const FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Personalities::Profile);
			const RigLights::FHeadLight Closed = RigLights::LightFor(FlashedBy(State, 0.0), Image, State.FocusDistance);
			TestTrue(TEXT("Lit between flashes"), Closed.bIsLit);
			TestEqual(TEXT("Candela between flashes"), Closed.Candelas, 0.0);
			TestEqual(TEXT("Candela half through a flash"), RigLights::LightFor(FlashedBy(State, 0.5), Image, State.FocusDistance).Candelas, 0.5 * RigLights::FullCandelas(6.0), 1e-6);
		});

		It(TEXT("takes the colour wheel's brighter filter of each band for its light where the wheel is split"), [this]() {
			FFixtureState State = Head(1.0, 1.0, 6.0);
			State.Cyan = State.Magenta = State.Yellow = 0.0;
			State.ColorWheel = 1.5;
			const FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Personalities::Profile);
			const RigLights::FHeadLight Light = RigLights::LightFor(State, Image, State.FocusDistance);
			TestTrue(TEXT("Shaped"), Light.bIsShaped);
			TestTrue(FString::Printf(TEXT("Colour %s, envelope %s"), *Light.Color.ToString(), *Image.Envelope.ToString()), Light.Color.Equals(Image.Envelope, 1e-4f));
		});

		It(TEXT("closes the disc with the iris and softens its edge by the lens's defocus at the throw"), [this]() {
			FFixtureState State = Head(1.0, 1.0, 10.0);
			State.Iris = 0.0;
			State.FocusDistance = 20.0;
			const FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Personalities::Profile);
			const RigLights::FHeadLight Sharp = RigLights::LightFor(State, Image, 20.0);
			const double TanHalf = FMath::Tan(FMath::DegreesToRadians(5.0));
			TestEqual(TEXT("Outer half angle at the focus"), Sharp.OuterConeDegrees, FMath::RadiansToDegrees(FMath::Atan(0.1 * TanHalf)), 1e-9);

			const RigLights::FHeadLight Soft = RigLights::LightFor(State, Image, 5.0);
			const double Defocus = FMath::Tan(FMath::DegreesToRadians(FixtureOptics::DefocusDegrees(5.0, 20.0, Personalities::Profile))) / TanHalf;
			TestEqual(TEXT("Outer half angle at a quarter of the focus"), Soft.OuterConeDegrees, FMath::RadiansToDegrees(FMath::Atan((0.1 + Defocus) * TanHalf)), 1e-9);
			TestTrue(TEXT("The blur lowers the peak"), Soft.Candelas < Sharp.Candelas);
		});
	});

	Describe(TEXT("GlowFor"), [this]() {
		/**
		 * The glow of a head's front lens for its channels, through its whole optical train.
		 */
		const auto Glow = [](const FFixtureState& State) {
			const FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Personalities::Profile);
			return RigLights::GlowFor(State, Image, RigLights::LightFor(State, Image, State.FocusDistance));
		};

		It(TEXT("spreads the share of the beam's flux the optics scatter over the front lens"), [this, Glow]() {
			FFixtureState Open;
			Open.Dimmer = 1.0;
			Open.Zoom = 5.0;
			// 2,875,000 cd over a cone of 5 degrees is 17,192 lm; .009 of it over an 18 cm lens is 6,081 lm/m2.
			TestEqual(TEXT("Open white at 5 degrees"), static_cast<double>(Glow(Open).Scattered.G), 6081.0, 63.0);
			TestEqual(TEXT("The beam's half angle's sine"), Glow(Open).FieldSine, 0.04362, 1e-4);

			Open.Iris = 0.0;
			TestTrue(TEXT("The iris closed passes a hundredth of it"), Glow(Open).Scattered.G < 0.02 * 6081.0);
			Open.Dimmer = 0.0;
			TestEqual(TEXT("A dark head"), BrightestBand(Glow(Open).Scattered), 0.0f);
		});

		It(TEXT("mixes the two filters of a split colour wheel, and says how much of the light is frosted"), [this, Glow]() {
			FFixtureState Split;
			Split.Dimmer = 1.0;
			Split.ColorWheel = 1.5;
			Split.HeavyFrost = 0.6;
			const FLinearColor One = FixtureColor::SlotFilter(Personalities::Profile, 1);
			const FLinearColor Two = FixtureColor::SlotFilter(Personalities::Profile, 2);
			const FLinearColor Seen = Glow(Split).Scattered;
			const FLinearColor Mixed = 0.5f * (One + Two);
			const FLinearColor SeenHue = (Seen / BrightestBand(Seen)).CopyWithNewOpacity(1.0f);
			const FLinearColor MixedHue = (Mixed / BrightestBand(Mixed)).CopyWithNewOpacity(1.0f);
			TestTrue(FString::Printf(TEXT("%s has the hue of %s"), *SeenHue.ToString(), *MixedHue.ToString()), SeenHue.Equals(MixedHue, 0.01f));
			TestEqual(TEXT("Frosted"), Glow(Split).Frost, 0.6, 1e-9);
		});
	});

	Describe(TEXT("PoseFor"), [this]() {
		It(TEXT("puts the lens .27 m out along the beam from the pivot"), [this]() {
			const FRigFixture& Apron = RigLayout::Fixtures()[0];
			FFixtureState State = Head(1.0, 1.0, 6.0);
			State.Pan = 30.0;
			State.Tilt = 60.0;

			const RigLights::FHeadPose Pose = RigLights::PoseFor(Apron, State, RigLayout::RestState(Apron.Carrier));
			const FVector Beam = FixtureAim::Direction(Apron.Mounting, 0.0, {30.0, 60.0});

			TestEqual(TEXT("Pivot"), Pose.Pivot, Apron.PlanPosition, 1e-6);
			TestEqual(TEXT("Beam"), Pose.Beam, Beam, 1e-9);
			TestEqual(TEXT("Lens"), Pose.Lens, Apron.PlanPosition + 0.27 * Beam, 1e-6);
		});
	});

	Describe(TEXT("BeamFor"), [this]() {
		It(TEXT("runs from the lens to where its axis meets the hall"), [this]() {
			const FRigFixture& RearTruss = RigLayout::Fixtures()[FixtureGroupSizes[0] + 20];
			FFixtureState State = Head(1.0, 1.0, 8.0);
			State.Pan = -20.0;
			State.Tilt = 35.0;

			const RigLights::FHeadPose Pose = RigLights::PoseFor(RearTruss, State, RigLayout::RestState(RearTruss.Carrier));
			const RigLights::FHeadBeam Beam = RigLights::BeamFor(Pose, OpenLight(State));

			TestEqual(TEXT("Axis"), Beam.Axis, Pose.Beam, 1e-9);
			TestEqual(TEXT("Lens on the axis"), Beam.Apex + Beam.Start * Beam.Axis, Pose.Lens, 1e-6);
			TestEqual(TEXT("Throw, metres"), Beam.End - Beam.Start, LaserBeams::ReachInHall(Pose.Lens, Pose.Beam), 1e-6);
			TestEqual(TEXT("Tangent of the half angle"), Beam.TanHalfAngle, FMath::Tan(FMath::DegreesToRadians(4.0)), 1e-9);
		});

		It(TEXT("lands with the light its shaft has not scattered out"), [this]() {
			const RigLights::FHeadLight Light = OpenLight(Head(1.0, 1.0, 5.0));
			RigLights::FHeadBeam Beam = RigLights::BeamFor(RigLights::FHeadPose(), Light);
			Beam.End = Beam.Start + 20.0;

			TestEqual(TEXT("Candela at the pool, 20 m on"), RigLights::PoolCandelas(Light, Beam), Light.Candelas * FMath::Exp(-20.0 * StageHaze::BeamExtinction), Light.Candelas * 1e-6);
		});

		It(TEXT("puts its apex where the front lens's rim meets the beam's edge"), [this]() {
			const RigLights::FHeadBeam Beam = RigLights::BeamFor(RigLights::FHeadPose(), OpenLight(Head(1.0, 1.0, 5.0)));
			TestEqual(TEXT("The beam's radius at the lens, metres"), Beam.Start * Beam.TanHalfAngle, 0.09, 1e-9);
		});

		It(TEXT("runs on past where its middle lands on a slant, to where the last of its light does"), [this]() {
			// A beam 10 degrees wide from 5 m over the deck, 30 degrees below level toward
			// the audience: its middle lands 10 m on, its upper edge, 25 degrees below level,
			// 11.8 m on, which is 11.8 m along the axis less a little for its own slant.
			const double HalfAngle = FMath::DegreesToRadians(5.0);
			const FVector Axis(0.0, -0.5, FMath::Sqrt(0.75));
			RigLights::FHeadBeam Beam = {.Apex = FVector(0.0, 5.0 + 1.47, -14.0), .Axis = Axis, .TanHalfAngle = FMath::Tan(HalfAngle), .Start = 1.0};
			Beam.End = Beam.Start + LaserBeams::ReachInHall(Beam.Apex + Axis, Axis);
			const double Last = RigLights::LastLanding(Beam);

			TestEqual(TEXT("The middle, metres"), Beam.End, 10.0, 0.05);
			TestEqual(TEXT("The last, metres along the axis"), Last, 5.0 / FMath::Sin(FMath::DegreesToRadians(25.0)) * FMath::Cos(HalfAngle), 0.15);
		});
	});

	Describe(TEXT("RaysOf"), [this]() {
		It(TEXT("spreads a tile of rays over the beam's field, from its image's lower left to its upper right, and counts from the lens"), [this]() {
			using namespace LightReachLayout;

			// The image's right is the beam crossed with its top, as the rig hangs it.
			const RigLights::FHeadBeam Beam = {.Apex = FVector(1.0, 9.0, 2.0), .Axis = FVector::ZAxisVector, .TanHalfAngle = 0.1, .Start = 0.9, .End = 20.0};
			const FVector Right = FVector::ZAxisVector ^ FVector::YAxisVector;
			const FLightRays Rays = RigLights::RaysOf(Beam, Right, 65);

			TestEqual(TEXT("The 66th head's tile"), Rays.Texel, FIntPoint(HeadSamples, HeadRows + HeadSamples));
			TestEqual(TEXT("Rays"), Rays.Size, FIntPoint(HeadSamples, HeadSamples));
			TestEqual(TEXT("They start at the apex"), Rays.Start, Beam.Apex, 1e-9);
			TestEqual(TEXT("They count from the lens"), Rays.Begins, 0.9, 1e-9);
			TestEqual(TEXT("The first"), Rays.Direction(FIntPoint(0, 0)), (FVector::ZAxisVector - 0.1 * Right - 0.1 * FVector::YAxisVector).GetSafeNormal(), 1e-9);
			TestEqual(TEXT("The last"), Rays.Direction(FIntPoint(HeadSamples - 1, HeadSamples - 1)), (FVector::ZAxisVector + 0.1 * Right + 0.1 * FVector::YAxisVector).GetSafeNormal(), 1e-9);
		});
	});
}

void FRigLightsSpec::DescribeRig()
{
	using namespace Perihelion;

	Describe(TEXT("The rig's lights"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("RigLightsSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			Stage = World->SpawnActor<APerihelionStage>();
		});

		AfterEach([this]() {
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		It(TEXT("hang one spot light under MegaLights for each of the rig's heads, each stopped by what stands in its way"), [this]() {
			const int32 Lights = CountLights([](const USpotLightComponent& Light) {
				return Light.bAllowMegaLights && Light.Mobility == EComponentMobility::Movable && Light.CastShadows;
			});

			TestEqual(TEXT("Movable MegaLights spot lights that cast shadows"), Lights, FixtureCount);
		});

		It(TEXT("shine as the score sets them unless a capture asks for a showcase, which lights one head alone and leaves nothing behind"), [this]() {
			if (IConsoleVariable* const Optics = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.RigLights.Optics")); TestNotNull(TEXT("The showcase's variable"), Optics))
			{
				TestShowcaseOfOne(*Optics);
			}
		});

		It(TEXT("shine a row alone where a capture asks for it, to see what the row lights, and all of them otherwise"), [this]() {
			if (IConsoleVariable* const Groups = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.RigLights.Groups")); TestNotNull(TEXT("The rows' variable"), Groups))
			{
				TestRowsAlone(*Groups);
			}
		});

		It(TEXT("leave the shaft in the haze to the beams: no light scatters into the volumetric fog as well"), [this]() {
			const int32 Clear = CountLights([](const USpotLightComponent& Light) {
				return Light.VolumetricScatteringIntensity == 0.0f;
			});

			TestEqual(TEXT("Lights that leave the fog alone"), Clear, FixtureCount);
		});

		It(TEXT("draw each lit head's beam with its light's colour and intensity, and hide a dark head's"), [this]() {
			const FShowFrame Frame = Score::FrameAt(41.75);
			Show(Frame);

			const UInstancedStaticMeshComponent* const Beams = Find<UInstancedStaticMeshComponent>(TEXT("FixtureBeams"));

			if (TestNotNull(TEXT("The beams (the Generator wrote their mesh)"), Beams) && TestEqual(TEXT("Beams"), Beams->GetInstanceCount(), FixtureCount))
			{
				TestBeamsDraw(Frame, *Beams);
			}
		});

		It(TEXT("hide the beams of whole rows that are dark from the first frame on, and show them once they light"), [this]() {
			const FShowFrame Dark = OuterRowsDarkFrame();
			Show(Dark);

			const UInstancedStaticMeshComponent* const Beams = Find<UInstancedStaticMeshComponent>(TEXT("FixtureBeams"));

			if (TestNotNull(TEXT("The beams (the Generator wrote their mesh)"), Beams))
			{
				TestBeamsDraw(Dark, *Beams);
				const FShowFrame Lit = Score::FrameAt(41.75);
				Show(Lit);
				TestBeamsDraw(Lit, *Beams);
			}
		});

		It(TEXT("draw one face of a beam's cone along every way to look from inside it, along the beam as well as across, so a camera in a beam sees no hole in it"), [this]() {
			const UInstancedStaticMeshComponent* const Beams = Find<UInstancedStaticMeshComponent>(TEXT("FixtureBeams"));

			if (TestNotNull(TEXT("The beams (the Generator wrote their mesh)"), Beams))
			{
				// A third of the way along the cone, off its axis; its end lies a metre from its apex.
				const FVector Eye = StageSpace::Position(FVector(0.04, 0.03, 0.33));
				constexpr int32 Ways = 500;
				int32 Holes = 0;
				int32 Twice = 0;

				for (int32 Way = 0; Way < Ways; ++Way)
				{
					// Even over the sphere, by the golden angle.
					const double Up = 1.0 - 2.0 * (Way + 0.5) / Ways;
					const double Turn = UE_DOUBLE_PI * (3.0 - FMath::Sqrt(5.0)) * Way;
					const double Across = FMath::Sqrt(1.0 - Up * Up);
					const int32 Faces = FacesSeen(*Beams->GetStaticMesh(), Eye, FVector(Across * FMath::Cos(Turn), Across * FMath::Sin(Turn), Up));
					Holes += Faces == 0 ? 1 : 0;
					Twice += Faces > 1 ? 1 : 0;
				}

				TestEqual(TEXT("Ways with no face"), Holes, 0);
				TestEqual(TEXT("Ways with more than one"), Twice, 0);
			}
		});

		It(TEXT("leave the haze in front of a beam to the beam's own integral: the engine, which would dim its light by how far the cone's face stands, keeps its fog off it"), [this]() {
			const UInstancedStaticMeshComponent* const Beams = Find<UInstancedStaticMeshComponent>(TEXT("FixtureBeams"));

			if (TestNotNull(TEXT("The beams"), Beams) && TestNotNull(TEXT("Their material (the Generator wrote it)"), Beams->GetMaterial(0)))
			{
				TestFalse(TEXT("The engine's fog on the cone"), Beams->GetMaterial(0)->GetMaterial()->bUseTranslucencyVertexFog);
			}
		});

		It(TEXT("aim, place, colour and dim every light as its head's channels say, at the busiest and a quiet moment of the show"), [this]() {
			TestLightsShow(41.75);
			TestLightsShow(82.0);
		});

		It(TEXT("light each lit head's lens glass with the light its optics scatter, and leave a dark head's dark"), [this]() {
			const FShowFrame Frame = Score::FrameAt(41.75);
			Show(Frame);

			const UInstancedStaticMeshComponent* const Heads = Find<UInstancedStaticMeshComponent>(TEXT("FixtureHeads"));

			if (TestNotNull(TEXT("The heads (the Generator wrote their mesh)"), Heads) && TestEqual(TEXT("Heads"), Heads->GetInstanceCount(), FixtureCount))
			{
				TestEqual(TEXT("The heads carry the lens's custom data"), Heads->NumCustomDataFloats, LensLight::CustomDataCount);
				TestLensesGlow(Frame, *Heads);
			}
		});

		It(TEXT("give heads with the same image, each in focus where it lands, one tile of the images' atlas, and a disc none"), [this]() {
			Show(ApronGoboFrame());
			const UInstancedStaticMeshComponent* const Beams = Find<UInstancedStaticMeshComponent>(TEXT("FixtureBeams"));

			if (TestNotNull(TEXT("The beams"), Beams))
			{
				TestApronShares(*Beams);
			}
		});

		It(TEXT("say of each head which tile its beam shows and which way its image's right is, and of an open one that it is a disc"), [this]() {
			Show(ApronGoboFrame());
			const UPerihelionRigLightsPart* const Rig = Stage->FindComponentByClass<UPerihelionRigLightsPart>();
			const UInstancedStaticMeshComponent* const Beams = Find<UInstancedStaticMeshComponent>(TEXT("FixtureBeams"));

			if (!TestNotNull(TEXT("The rig"), Rig) || !TestNotNull(TEXT("The beams"), Beams))
			{
				return;
			}

			for (const int32 Index : {0, FixtureGroupSizes[0] - 1, FixtureGroupSizes[0]})
			{
				const RigLights::FShownImage Shown = Rig->ShownImage(Index);
				const TConstArrayView<float> Data = TConstArrayView<float>(Beams->PerInstanceSMCustomData).Slice(Index * RigLights::BeamDataFloats, RigLights::BeamDataFloats);
				const FVector Right = Beams->GetComponentTransform().TransformVectorNoScale(StageSpace::Direction(Shown.Right));

				TestEqual(FString::Printf(TEXT("Head %d's tile, as its shaft reads it"), Index), Shown.Tile, FMath::RoundToInt32(Data[RigLights::BeamTileData]));
				TestEqual(FString::Printf(TEXT("Head %d's image's right, as its shaft reads it"), Index), Right, FVector(CustomData::Read(Data, RigLights::BeamImageRightData)), 1e-5);
				TestEqual(FString::Printf(TEXT("Head %d has a tile"), Index), Shown.Tile >= 0, Index < FixtureGroupSizes[0]);
			}

			TestEqual(TEXT("A head the rig does not have"), Rig->ShownImage(FixtureCount).Tile, -1);
		});

		It(TEXT("write all of a lit head's beam into its instance: its cone from the lens on, its light, its image and which head it is"), [this]() {
			constexpr int32 Index = 5;
			FShowFrame Frame = ApronGoboFrame();
			Frame.Fixtures[Index].HeavyFrost = 1.0;
			Frame.Fixtures[Index].FocusDistance = 12.0;
			Show(Frame);
			const UPerihelionRigLightsPart* const Rig = Stage->FindComponentByClass<UPerihelionRigLightsPart>();
			const UInstancedStaticMeshComponent* const Beams = Find<UInstancedStaticMeshComponent>(TEXT("FixtureBeams"));

			if (!TestNotNull(TEXT("The rig"), Rig) || !TestNotNull(TEXT("The beams"), Beams))
			{
				return;
			}

			const FFixtureState& State = Frame.Fixtures[Index];
			const FRigFixture& Fixture = RigLayout::Fixtures()[Index];
			const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, State, RigLayout::CarrierState(Frame, Fixture.Carrier));
			const RigLights::FHeadLight Light = Design(Frame, Index);
			const FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Personalities::Profile);
			const FTransform& Component = Beams->GetComponentTransform();
			const TConstArrayView<float> Data = TConstArrayView<float>(Beams->PerInstanceSMCustomData).Slice(Index * RigLights::BeamDataFloats, RigLights::BeamDataFloats);
			const FVector Axis(CustomData::Read(Data, RigLights::BeamAxisData));
			const FVector Lens = FVector(CustomData::Read(Data, RigLights::BeamApexData)) + Data[RigLights::BeamStartData] * Axis;
			TestEqual(TEXT("The way it points"), Axis, Component.TransformVectorNoScale(StageSpace::Direction(Pose.Beam)), 1e-5);
			TestEqual(TEXT("Its lens"), Lens, Component.TransformPosition(StageSpace::Position(Pose.Lens)), Millimetre);
			TestEqual(TEXT("As wide there as the lens"), static_cast<double>(Data[RigLights::BeamStartData] * Data[RigLights::BeamTanHalfAngleData]), Personalities::Profile.LensRadius() * StageSpace::CentimetresPerMetre, Millimetre);
			TestEqual(TEXT("Where it ends"), static_cast<double>(Data[RigLights::BeamEndData]), RigLights::LastLanding(RigLights::BeamFor(Pose, Light)) * StageSpace::CentimetresPerMetre, 0.5);

			const FVector3f Intensity(Light.Color * static_cast<float>(Light.Candelas));
			TestTrue(TEXT("It is bright"), Intensity.GetMax() > 1000.0f);
			TestTrue(TEXT("Its intensity"), CustomData::Read(Data, RigLights::BeamIntensityData).Equals(Intensity, Intensity.GetMax() * 1e-5f));

			const RigLights::FShownImage Shown = Rig->ShownImage(Index);
			TestEqual(TEXT("Its image's right"), FVector(CustomData::Read(Data, RigLights::BeamImageRightData)), Component.TransformVectorNoScale(StageSpace::Direction(Shown.Right)), 1e-5);
			TestTrue(TEXT("It has a tile"), Shown.Tile >= 0);
			TestEqual(TEXT("Its tile"), FMath::RoundToInt32(Data[RigLights::BeamTileData]), Shown.Tile);
			TestEqual(TEXT("Its flat share"), static_cast<double>(Data[RigLights::BeamFlatShareData]), Light.FlatShare, 1e-5);
			TestEqual(TEXT("Its focus, 12 m"), Data[RigLights::BeamFocusData], 1200.0f);
			TestTrue(TEXT("Its light crosses a frost"), Image.FrostShare > 0.0 && Image.FrostBlur > 0.0);
			TestEqual(TEXT("The share that does"), static_cast<double>(Data[RigLights::BeamFrostShareData]), Image.FrostShare, 1e-5);
			TestEqual(TEXT("How far it spreads"), static_cast<double>(Data[RigLights::BeamFrostSpreadData]), Image.FrostBlur / Image.FieldRadius, 1e-5);
			TestEqual(TEXT("Its head"), Data[RigLights::BeamHeadData], static_cast<float>(Index));
		});

		It(TEXT("write where along a beam a CO2 jet's fog cuts it, before it ends, and how much passes"), [this]() {
			Show(Score::FrameAt(61.0));
			const UInstancedStaticMeshComponent* const Beams = Find<UInstancedStaticMeshComponent>(TEXT("FixtureBeams"));

			if (!TestNotNull(TEXT("The beams"), Beams))
			{
				return;
			}

			int32 Cut = 0;

			for (int32 Index = 0; Index < FixtureCount; ++Index)
			{
				const TConstArrayView<float> Data = TConstArrayView<float>(Beams->PerInstanceSMCustomData).Slice(Index * RigLights::BeamDataFloats, RigLights::BeamDataFloats);
				const float Passes = Data[RigLights::BeamCutPassesData];

				if (Passes > 0.0f && Passes < 0.8f)
				{
					++Cut;
					const float From = Data[RigLights::BeamCutFromData];
					const float To = Data[RigLights::BeamCutToData];
					TestTrue(FString::Printf(TEXT("Head %d's beam is cut from %.0f to %.0f cm"), Index, From, To), From > 0.0f && From < To && From < Data[RigLights::BeamEndData]);
				}
			}

			TestTrue(TEXT("Some beams lose a fifth or more"), Cut > 0);
		});

		It(TEXT("lose the same share of a beam's shaft and of its pool to a CO2 jet's fog in its way, and give it back once the fog is gone"), [this]() {
			const FShowFrame Fogged = Score::FrameAt(61.0);
			FShowFrame Clear = Fogged;

			for (FCo2JetState& Jet : Clear.Show.Effects.Devices.Co2Jets)
			{
				Jet.Shot.bHasFired = false;
			}

			/**
			 * The heads' intensities, candela.
			 */
			const auto Candelas = [this]() {
				TArray<double> All;

				for (int32 Index = 0; Index < FixtureCount; ++Index)
				{
					All.Add(Find<USpotLightComponent>(FString::Printf(TEXT("FixtureLight%03d"), Index))->Intensity);
				}

				return All;
			};

			Show(Clear);
			const TArray<double> Whole = Candelas();
			Show(Fogged);
			const TArray<double> Lost = Candelas();
			const UInstancedStaticMeshComponent* const Beams = Find<UInstancedStaticMeshComponent>(TEXT("FixtureBeams"));

			if (!TestNotNull(TEXT("The beams"), Beams))
			{
				return;
			}

			int32 Dimmed = 0;

			for (int32 Index = 0; Index < FixtureCount; ++Index)
			{
				// A dark head's light keeps its last intensity, unseen.
				if (Design(Clear, Index).bIsLit)
				{
					const double Passes = Beams->PerInstanceSMCustomData[Index * RigLights::BeamDataFloats + RigLights::BeamCutPassesData];
					Dimmed += Passes < 0.8 ? 1 : 0;
					TestEqual(FString::Printf(TEXT("Head %d's pool against its shaft"), Index), Lost[Index] / Whole[Index], Passes, 0.02);
				}
			}

			TestTrue(FString::Printf(TEXT("%d beams lose a fifth or more"), Dimmed), Dimmed > 0);

			Show(Clear);
			const TArray<double> Back = Candelas();

			for (int32 Index = 0; Index < FixtureCount; ++Index)
			{
				TestEqual(FString::Printf(TEXT("Head %d's light once the fog is gone"), Index), Back[Index], Whole[Index], Whole[Index] * 0.02);
			}
		});

		It(TEXT("ask where each lit head's beam ends, from its own housing on, and nothing for a dark one"), [this]() {
			const FShowFrame Frame = Score::FrameAt(41.75);
			Show(Frame);
			UPerihelionRigLightsPart* const Rig = Stage->FindComponentByClass<UPerihelionRigLightsPart>();
			UPerihelionLightReach* const Reach = NewObject<UPerihelionLightReach>(Stage);

			if (!TestNotNull(TEXT("The rig"), Rig))
			{
				return;
			}

			Rig->ShowLight(Frame, *Reach);
			int32 Lit = 0;

			for (int32 Index = 0; Index < FixtureCount; ++Index)
			{
				Lit += Design(Frame, Index).bIsLit ? 1 : 0;
			}

			TestEqual(TEXT("Lights asked for"), Reach->Asked().Num(), Lit);

			for (const FLightRays& Rays : Reach->Asked())
			{
				TestTrue(TEXT("Its housing is passed over"), Rays.PassedOver.Component == Find<UInstancedStaticMeshComponent>(TEXT("FixtureHeads")) && Design(Frame, Rays.PassedOver.Instance).bIsLit);
			}
		});

		It(TEXT("show a strobing head as much of its flash as the desk plays"), [this]() {
			FShowFrame Frame = Score::FrameAt(41.75);
			FFixtureState& State = Frame.Fixtures[0];
			State.Dimmer = 1.0;
			State.Shutter = 1.0;
			State.ShutterMode = EShutterMode::Strobe;
			State.StrobeRate = 10.0;
			Show(Frame);
			const USpotLightComponent* const Light = Find<USpotLightComponent>(TEXT("FixtureLight000"));

			if (!TestNotNull(TEXT("The first head's light"), Light))
			{
				return;
			}

			const float InFlash = Light->Intensity;
			State.Flashed = 0.0;
			Show(Frame);

			TestTrue(FString::Printf(TEXT("Inside a flash, %f cd"), InFlash), InFlash > 0.0f);
			TestEqual(TEXT("Between flashes"), Light->Intensity, 0.0f);
		});

		It(TEXT("turn each head on its yoke to its beam"), [this]() {
			const FShowFrame Frame = Score::FrameAt(41.75);
			Show(Frame);

			const UInstancedStaticMeshComponent* const Heads = Find<UInstancedStaticMeshComponent>(TEXT("FixtureHeads"));

			if (TestNotNull(TEXT("The heads"), Heads))
			{
				TestHeadsTurn(Frame, *Heads);
			}
		});
	});
}

#endif

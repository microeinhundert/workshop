#include "Props/PropsPart.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Logging/StructuredLog.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

#include "PropsLayout.h"
#include "ShowFrame.h"
#include "StageAssets.h"
#include "StageSpace.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionProps, Log, All);

namespace
{
	using namespace Perihelion;

	/** A turn about an axis of the stage plan, degrees. */
	FQuat Turn(const FVector& Axis, const double Degrees)
	{
		return FQuat(Axis, FMath::DegreesToRadians(Degrees));
	}

	/** A hung fixture's frame: the upright one turned 180 degrees about z. */
	const FQuat Hung = Turn(FVector::ZAxisVector, 180.0);

	UStaticMesh* LoadMesh(const FString& Name)
	{
		UStaticMesh* const Mesh = LoadObject<UStaticMesh>(nullptr, *StageAssets::ObjectPath(StageAssets::MeshPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (!Mesh)
		{
			UE_LOGFMT(LogPerihelionProps, Warning, "The props leave out {Mesh}: the Generator has not written it.", Name);
		}

		return Mesh;
	}

	TArray<FTransform> Placements(TConstArrayView<FVector> Positions, const FQuat& Rotation = FQuat::Identity)
	{
		TArray<FTransform> Result;

		for (const FVector& Position : Positions)
		{
			Result.Add(FTransform(Rotation, Position));
		}

		return Result;
	}

	/** A component of the stage actor's, named; an earlier build's component of the name is moved out of the way first, so a rebuild keeps the names Remote Control reaches them by. */
	template <typename TComponent> TComponent* NewComponent(AActor& Owner, const FName Name)
	{
		if (UObject* const Earlier = StaticFindObjectFast(nullptr, &Owner, Name))
		{
			Earlier->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional);
		}

		return NewObject<TComponent>(&Owner, Name);
	}

	/** The clamps of the fixtures one carrier holds, in its frame. */
	TArray<FTransform> Clamps(const ECarrier Carrier, const int32 CarrierIndex)
	{
		TArray<FTransform> Result;

		for (const FRigFixture& Fixture : RigLayout::Fixtures())
		{
			if (PropsLayout::MountOf(Fixture) == PropsLayout::EFixtureMount::Clamp && Fixture.Carrier == Carrier && Fixture.CarrierIndex == CarrierIndex)
			{
				Result.Add(FTransform(Hung, Fixture.Position));
			}
		}

		return Result;
	}

	/** A carrier's transform in Unreal's world for its state. */
	FTransform CarrierPose(const ECarrier Carrier, const int32 Index, const FTrussState& State)
	{
		return StageSpace::Transform(RigLayout::CarrierTransform(Carrier, Index, State));
	}
}

void UPerihelionPropsPart::Assemble()
{
	for (USceneComponent* const Component : Built)
	{
		if (Component)
		{
			Component->DestroyComponent();
		}
	}

	Built.Reset();
	RailRoots.Reset();
	BattenRoots.Reset();
	StageRoot = &AddRoot(TEXT("PropsStage"), *this, FTransform::Identity);
	SoloRoot = &AddRoot(TEXT("PropsSolo"), *this, FTransform(PropsLayout::SoloSetOrigin));

	// The fixtures' mounts: pads under the standing ones, clamps over the hung ones, the ladders' steel and masts.
	AddInstances(TEXT("BasePads"), *StageRoot, StageAssets::FixtureBasePadMesh, Placements(PropsLayout::BasePads()));
	AddInstances(TEXT("StageClamps"), *StageRoot, StageAssets::FixtureClampMesh, Clamps(ECarrier::Fixed, 0));

	for (int32 Rail = 0; Rail < RailCount; ++Rail)
	{
		USceneComponent& Root = AddRoot(*FString::Printf(TEXT("PropsRail%d"), Rail), *StageRoot, RigLayout::CarrierTransform(ECarrier::Rail, Rail, RigLayout::RestState(ECarrier::Rail, Rail)));
		AddInstances(*FString::Printf(TEXT("PropsRail%dClamps"), Rail), Root, StageAssets::FixtureClampMesh, Clamps(ECarrier::Rail, Rail));
		RailRoots.Add(&Root);
	}

	for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
	{
		USceneComponent& Root = AddRoot(*FString::Printf(TEXT("PropsFlown%d"), Batten), *StageRoot, RigLayout::CarrierTransform(ECarrier::FlownBatten, Batten, RigLayout::RestState(ECarrier::FlownBatten, Batten)));
		AddInstances(*FString::Printf(TEXT("PropsFlown%dClamps"), Batten), Root, StageAssets::FixtureClampMesh, Clamps(ECarrier::FlownBatten, Batten));
		BattenRoots.Add(&Root);
	}

	AddMesh(TEXT("Rigging"), *StageRoot, StageAssets::PropsRiggingMesh, FTransform::Identity);

	for (const PropsLayout::FTrussPlacement& Truss : PropsLayout::MountTrusses())
	{
		AddMesh(*FString::Printf(TEXT("MountTruss%d"), Built.Num()), *StageRoot, StageAssets::TrussMesh(Truss.Type), Truss.Placement);
	}

	// The front of the stage and the effect devices.
	TArray<FVector> Leads;

	for (const int32 Slot : PropsLayout::ApronSlots())
	{
		Leads.Add(FVector(PropsLayout::ApronPitch * Slot, 0.0, 0.0));
	}

	AddMesh(TEXT("FrontOfStage"), *StageRoot, StageAssets::FrontOfStageMesh, FTransform::Identity);
	AddMesh(TEXT("RiserTrim"), *StageRoot, StageAssets::RiserTrimMesh, FTransform::Identity);
	AddMesh(TEXT("RiserEdgeLights"), *StageRoot, StageAssets::RiserEdgeLightsMesh, FTransform::Identity);
	AddInstances(TEXT("PitUnits"), *StageRoot, StageAssets::PitUnitMesh, Placements(PropsLayout::PitUnits()));
	AddInstances(TEXT("Barricades"), *StageRoot, StageAssets::BarricadeMesh, Placements(PropsLayout::Barricades()));
	AddInstances(TEXT("ApronLeads"), *StageRoot, StageAssets::ApronLeadMesh, Placements(Leads));
	AddInstances(TEXT("Co2Nozzles"), *StageRoot, StageAssets::Co2NozzleMesh, Placements(PropsLayout::Co2Nozzles()));
	AddInstances(TEXT("PyroJets"), *StageRoot, StageAssets::PyroJetMesh, Placements(PropsLayout::PyroJets()));
	AddInstances(TEXT("LaserProjectors"), *StageRoot, StageAssets::LaserProjectorMesh, Placements(PropsLayout::LaserProjectors()));

	// The booth set.
	TArray<FTransform> OuterPlayers;

	for (int32 Player = 0; Player < PropsLayout::BoothPlayers().Num(); ++Player)
	{
		if (PropsLayout::IsOuterPlayer(Player))
		{
			OuterPlayers.Add(PropsLayout::BoothPlayers()[Player]);
		}
	}

	AddMesh(TEXT("Booth"), *StageRoot, StageAssets::BoothMesh, FTransform::Identity);
	AddMesh(TEXT("BoothBlocks"), *StageRoot, StageAssets::BoothBlocksMesh, FTransform::Identity);
	AddMesh(TEXT("Skirt"), *StageRoot, StageAssets::BoothSkirtMesh, FTransform::Identity);
	AddInstances(TEXT("Players"), *StageRoot, StageAssets::BoothPlayerMesh, PropsLayout::BoothPlayers());
	AddInstances(TEXT("PlayerRails"), *StageRoot, StageAssets::BoothPlayerRailsMesh, OuterPlayers);
	AddInstances(TEXT("MonitorCabinets"), *StageRoot, StageAssets::MonitorCabinetMesh, PropsLayout::MonitorCabinets());

	// The solo view's set: its deck, its trusses, its steel and its fixture, pointing down at rest.
	const FTransform Fixture = PropsLayout::SoloFixture();
	AddMesh(TEXT("SoloDeck"), *SoloRoot, StageAssets::SoloDeckMesh, FTransform::Identity);
	AddMesh(TEXT("SoloSteel"), *SoloRoot, StageAssets::SoloSetMesh, PropsLayout::SoloBar());
	AddMesh(TEXT("SoloClamp"), *SoloRoot, StageAssets::FixtureClampMesh, FTransform(Hung, FVector(0.0, -RigLayout::HangDrop, 0.0)) * PropsLayout::SoloBar());
	AddMesh(TEXT("SoloBase"), *SoloRoot, StageAssets::FixtureBaseMesh, Fixture);
	AddMesh(TEXT("SoloYoke"), *SoloRoot, StageAssets::FixtureForkMesh, Fixture);
	AddMesh(TEXT("SoloHead"), *SoloRoot, StageAssets::FixtureBodyMesh, FTransform(Turn(FVector::XAxisVector, -90.0)) * Fixture);

	for (const PropsLayout::FTrussPlacement& Truss : PropsLayout::SoloTrusses())
	{
		AddMesh(*FString::Printf(TEXT("SoloTruss%d"), Built.Num()), *SoloRoot, StageAssets::TrussMesh(Truss.Type), Truss.Placement);
	}

	bShowsSolo = false;
	SoloRoot->SetVisibility(false, true);
}

void UPerihelionPropsPart::ApplyFrame(const Perihelion::FShowFrame& Frame)
{
	for (int32 Rail = 0; Rail < RailRoots.Num(); ++Rail)
	{
		RailRoots[Rail]->SetRelativeTransform(CarrierPose(ECarrier::Rail, Rail, Frame.Rails[Rail]));
	}

	for (int32 Batten = 0; Batten < BattenRoots.Num(); ++Batten)
	{
		BattenRoots[Batten]->SetRelativeTransform(CarrierPose(ECarrier::FlownBatten, Batten, Frame.Flown[Batten]));
	}

	if (StageRoot && SoloRoot && Frame.Show.bIsSolo != bShowsSolo)
	{
		bShowsSolo = Frame.Show.bIsSolo;
		StageRoot->SetVisibility(!bShowsSolo, true);
		SoloRoot->SetVisibility(bShowsSolo, true);
	}
}

void UPerihelionPropsPart::BeginPlay()
{
	Super::BeginPlay();

	if (FParse::Param(FCommandLine::Get(), TEXT("PropsPreviewFixtures")))
	{
		AddPreviewFixtures();
	}
}

USceneComponent& UPerihelionPropsPart::AddRoot(const FName Name, USceneComponent& Parent, const FTransform& Placement)
{
	USceneComponent* const Root = NewComponent<USceneComponent>(*GetOwner(), Name);
	Root->SetRelativeTransform(StageSpace::Transform(Placement));
	Register(*Root, Parent);
	return *Root;
}

UInstancedStaticMeshComponent* UPerihelionPropsPart::AddInstances(const FName Name, USceneComponent& Parent, const FString& Mesh, const TConstArrayView<FTransform> Placements)
{
	UStaticMesh* const StaticMesh = LoadMesh(Mesh);

	if (!StaticMesh)
	{
		return nullptr;
	}

	UInstancedStaticMeshComponent* const Instances = NewComponent<UInstancedStaticMeshComponent>(*GetOwner(), Name);
	Instances->SetStaticMesh(StaticMesh);
	Instances->SetMobility(EComponentMobility::Movable);
	TArray<FTransform> Carried;

	for (const FTransform& Placement : Placements)
	{
		Carried.Add(StageSpace::Transform(Placement));
	}

	Instances->AddInstances(Carried, false);
	Register(*Instances, Parent);
	return Instances;
}

void UPerihelionPropsPart::AddMesh(const FName Name, USceneComponent& Parent, const FString& Mesh, const FTransform& Placement)
{
	UStaticMesh* const StaticMesh = LoadMesh(Mesh);

	if (!StaticMesh)
	{
		return;
	}

	UStaticMeshComponent* const Component = NewComponent<UStaticMeshComponent>(*GetOwner(), Name);
	Component->SetStaticMesh(StaticMesh);
	Component->bEmissiveLightSource = StageAssets::IsEmissiveLightSource(Mesh);
	Component->SetMobility(EComponentMobility::Movable);
	Component->SetRelativeTransform(StageSpace::Transform(Placement));
	Register(*Component, Parent);
}

void UPerihelionPropsPart::AddPreviewFixtures()
{
	// At rest the standing fixtures look a little up toward the audience and the hung ones straight down.
	TArray<FTransform> Bases;
	TArray<FTransform> Heads;

	for (const FRigFixture& Fixture : RigLayout::Fixtures())
	{
		const bool bIsHung = Fixture.Mounting == EMounting::Hung;
		const FTransform Base(bIsHung ? Hung : FQuat::Identity, Fixture.PlanPosition);
		Bases.Add(Base);
		Heads.Add(FTransform(Turn(FVector::XAxisVector, bIsHung ? -90.0 : -20.0)) * Base);
	}

	AddInstances(TEXT("PreviewBases"), *StageRoot, StageAssets::FixtureBaseMesh, Bases);
	AddInstances(TEXT("PreviewYokes"), *StageRoot, StageAssets::FixtureForkMesh, Bases);
	AddInstances(TEXT("PreviewHeads"), *StageRoot, StageAssets::FixtureBodyMesh, Heads);
}

void UPerihelionPropsPart::Register(USceneComponent& Component, USceneComponent& Parent)
{
	Component.CreationMethod = EComponentCreationMethod::Instance;
	Component.SetupAttachment(&Parent);
	GetOwner()->AddInstanceComponent(&Component);

	if (GetOwner()->GetWorld())
	{
		Component.RegisterComponent();
	}

	Built.Add(&Component);
}

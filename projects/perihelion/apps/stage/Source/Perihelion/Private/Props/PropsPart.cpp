#include "Props/PropsPart.h"

#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "EngineUtils.h"
#include "Logging/StructuredLog.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

#include "Props/PropsAssets.h"
#include "Props/PropsLayout.h"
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

	/** The clamps of the fixtures hung from one parent, in its frame. */
	TArray<FTransform> Clamps(const ECarrier Parent, const int32 ParentIndex)
	{
		TArray<FTransform> Result;

		for (const PropsLayout::FFixturePlace& Place : PropsLayout::FixturePlaces())
		{
			if (Place.Mount == PropsLayout::EFixtureMount::Clamp && Place.Parent == Parent && Place.ParentIndex == ParentIndex)
			{
				Result.Add(FTransform(Hung, Place.Position));
			}
		}

		return Result;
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
	AddInstances(TEXT("BasePads"), *StageRoot, PropsAssets::BasePadMesh, Placements(PropsLayout::BasePads()));
	AddInstances(TEXT("StageClamps"), *StageRoot, StageAssets::FixtureClampMesh, Clamps(ECarrier::Fixed, 0));

	for (int32 Rail = 0; Rail < RailCount; ++Rail)
	{
		USceneComponent& Root = AddRoot(*FString::Printf(TEXT("Rail%d"), Rail), *StageRoot, FTransform(PropsLayout::RailPosition(Rail)));
		AddInstances(*FString::Printf(TEXT("Rail%dClamps"), Rail), Root, StageAssets::FixtureClampMesh, Clamps(ECarrier::Rail, Rail));
		RailRoots.Add(&Root);
	}

	for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
	{
		USceneComponent& Root = AddRoot(*FString::Printf(TEXT("Batten%d"), Batten), *StageRoot, FTransform(PropsLayout::FlownBattenPosition(Batten)));
		AddInstances(*FString::Printf(TEXT("Batten%dClamps"), Batten), Root, StageAssets::FixtureClampMesh, Clamps(ECarrier::FlownBatten, Batten));
		BattenRoots.Add(&Root);
	}

	AddMesh(TEXT("Rigging"), *StageRoot, PropsAssets::RiggingMesh, FTransform::Identity);

	for (const PropsLayout::FTrussPlacement& Truss : PropsLayout::MountTrusses())
	{
		AddMesh(*FString::Printf(TEXT("MountTruss%d"), Built.Num()), *StageRoot, StageAssets::TrussMesh(Truss.Length), Truss.Placement);
	}

	// The front of the stage and the effect devices.
	TArray<FVector> Leads;

	for (const int32 Slot : PropsLayout::ApronSlots())
	{
		Leads.Add(FVector(PropsLayout::ApronPitch * Slot, 0.0, 0.0));
	}

	AddMesh(TEXT("FrontOfStage"), *StageRoot, StageAssets::FrontOfStageMesh, FTransform::Identity);
	AddMesh(TEXT("RiserTrim"), *StageRoot, PropsAssets::RiserTrimMesh, FTransform::Identity);
	AddMesh(TEXT("RiserEdgeLights"), *StageRoot, PropsAssets::RiserEdgeLightsMesh, FTransform::Identity);
	AddInstances(TEXT("PitUnits"), *StageRoot, PropsAssets::PitUnitMesh, Placements(PropsLayout::PitUnits()));
	AddInstances(TEXT("Barricades"), *StageRoot, PropsAssets::BarricadeMesh, Placements(PropsLayout::Barricades()));
	AddInstances(TEXT("ApronLeads"), *StageRoot, PropsAssets::ApronLeadMesh, Placements(Leads));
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
	AddMesh(TEXT("BoothBlocks"), *StageRoot, PropsAssets::BoothBlocksMesh, FTransform::Identity);
	AddMesh(TEXT("Skirt"), *StageRoot, PropsAssets::SkirtMesh, FTransform::Identity);
	AddInstances(TEXT("Players"), *StageRoot, PropsAssets::PlayerMesh, PropsLayout::BoothPlayers());
	AddInstances(TEXT("PlayerRails"), *StageRoot, PropsAssets::PlayerRailsMesh, OuterPlayers);
	AddInstances(TEXT("MonitorCabinets"), *StageRoot, PropsAssets::MonitorCabinetMesh, PropsLayout::MonitorCabinets());

	// The solo view's set: its deck, its trusses, its steel and its fixture, pointing down at rest.
	const FTransform Fixture = PropsLayout::SoloFixture();
	AddMesh(TEXT("SoloDeck"), *SoloRoot, PropsAssets::SoloDeckMesh, FTransform::Identity);
	AddMesh(TEXT("SoloSteel"), *SoloRoot, StageAssets::SoloSetMesh, PropsLayout::SoloBar());
	AddMesh(TEXT("SoloClamp"), *SoloRoot, StageAssets::FixtureClampMesh, FTransform(Hung, FVector(0.0, -PropsLayout::HangDrop, 0.0)) * PropsLayout::SoloBar());
	AddMesh(TEXT("SoloBase"), *SoloRoot, StageAssets::FixtureBaseMesh, Fixture);
	AddMesh(TEXT("SoloYoke"), *SoloRoot, StageAssets::FixtureForkMesh, Fixture);
	AddMesh(TEXT("SoloHead"), *SoloRoot, StageAssets::FixtureBodyMesh, FTransform(Turn(FVector::XAxisVector, -90.0)) * Fixture);

	for (const PropsLayout::FTrussPlacement& Truss : PropsLayout::SoloTrusses())
	{
		AddMesh(*FString::Printf(TEXT("SoloTruss%d"), Built.Num()), *SoloRoot, StageAssets::TrussMesh(Truss.Length), Truss.Placement);
	}

	bShowsSolo = false;
	SoloRoot->SetVisibility(false, true);
}

void UPerihelionPropsPart::ApplyFrame(const Perihelion::FShowFrame& Frame)
{
	// A frame the score has not filled leaves its trusses on the floor: the rails and battens then stay where they were built.
	const auto Pose = [](const FVector& Rest, const FTrussState& State) {
		return StageSpace::Transform(FTransform(FQuat(FVector::ZAxisVector, FMath::DegreesToRadians(State.Tilt)), FVector(Rest.X, State.Height, Rest.Z)));
	};

	for (int32 Rail = 0; Rail < RailRoots.Num(); ++Rail)
	{
		if (Frame.Rails[Rail].Height > 0.0)
		{
			RailRoots[Rail]->SetRelativeTransform(Pose(PropsLayout::RailPosition(Rail), Frame.Rails[Rail]));
		}
	}

	for (int32 Batten = 0; Batten < BattenRoots.Num(); ++Batten)
	{
		if (Frame.Flown[Batten].Height > 0.0)
		{
			BattenRoots[Batten]->SetRelativeTransform(Pose(PropsLayout::FlownBattenPosition(Batten), Frame.Flown[Batten]));
		}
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

	// A view of the stage for a look at the props from a design view: `-PropsCamera=x,y,z,pitch,yaw,fov`, the position in the plan's metres, the angles in degrees, the field of view vertical.
	FString View;
	TArray<FString> Values;

	if (FParse::Value(FCommandLine::Get(), TEXT("PropsCamera="), View, false) && View.ParseIntoArray(Values, TEXT(","), true) == 6)
	{
		const FVector Position(FCString::Atod(*Values[0]), FCString::Atod(*Values[1]), FCString::Atod(*Values[2]));
		const double Pitch = FMath::DegreesToRadians(FCString::Atod(*Values[3]));
		const double Yaw = FMath::DegreesToRadians(FCString::Atod(*Values[4]));
		const double VerticalFieldOfView = FMath::DegreesToRadians(FCString::Atod(*Values[5]));
		const FVector Forward(-FMath::Sin(Yaw) * FMath::Cos(Pitch), FMath::Sin(Pitch), -FMath::Cos(Yaw) * FMath::Cos(Pitch));

		for (TActorIterator<ACameraActor> Camera(GetWorld()); Camera; ++Camera)
		{
			if (Camera->GetName() == TEXT("AudienceCamera"))
			{
				Camera->SetActorLocationAndRotation(StageSpace::Position(Position), FRotationMatrix::MakeFromX(StageSpace::Direction(Forward)).Rotator());
				Camera->GetCameraComponent()->SetFieldOfView(FMath::RadiansToDegrees(2.0 * FMath::Atan(FMath::Tan(0.5 * VerticalFieldOfView) * 16.0 / 9.0)));
				UE_LOGFMT(LogPerihelionProps, Display, "The audience camera looks from {View}.", View);
			}
		}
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
	Component->SetMobility(EComponentMobility::Movable);
	Component->SetRelativeTransform(StageSpace::Transform(Placement));
	Register(*Component, Parent);
}

void UPerihelionPropsPart::AddPreviewFixtures()
{
	// At rest the standing fixtures look a little up toward the audience and the hung ones straight down.
	TArray<FTransform> Bases;
	TArray<FTransform> Heads;

	for (const PropsLayout::FFixturePlace& Place : PropsLayout::FixturePlaces())
	{
		const FVector Parent = Place.Parent == ECarrier::Rail ? PropsLayout::RailPosition(Place.ParentIndex) : Place.Parent == ECarrier::FlownBatten ? PropsLayout::FlownBattenPosition(Place.ParentIndex) : FVector::ZeroVector;
		const bool bIsHung = Place.Mount != PropsLayout::EFixtureMount::Pad;
		const FTransform Base(bIsHung ? Hung : FQuat::Identity, Parent + Place.Position);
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

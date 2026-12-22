#include "Props/PropsPart.h"

#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

#include "PropsLayout.h"
#include "StageAssets.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;
	using StageSpace::PlanTurn;

	/** A hung fixture's frame: the upright one turned 180 degrees about z. */
	const FQuat Hung = PlanTurn(FVector::ZAxisVector, 180.0);

	/** Placements at positions, all turned alike. */
	TArray<FTransform> Placements(const TConstArrayView<FVector> Positions, const FQuat& Rotation = FQuat::Identity)
	{
		TArray<FTransform> Result;
		Result.Reserve(Positions.Num());

		for (const FVector& Position : Positions)
		{
			Result.Add(FTransform(Rotation, Position));
		}

		return Result;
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
}

void UPerihelionPropsPart::Build()
{
	// The fixtures' mounts: pads under the standing ones, clamps over the hung ones, on the stage and on each carrier, the ladders' steel and masts.
	NewInstancedPiece(TEXT("BasePads"), *this, StageAssets::FixtureBasePadMesh, Placements(PropsLayout::BasePads()));
	NewInstancedPiece(TEXT("StageClamps"), *this, StageAssets::FixtureClampMesh, Clamps(ECarrier::Fixed, 0));

	for (int32 Rail = 0; Rail < RailCount; ++Rail)
	{
		NewInstancedPiece(*FString::Printf(TEXT("PropsRail%dClamps"), Rail), Carrier(ECarrier::Rail, Rail), StageAssets::FixtureClampMesh, Clamps(ECarrier::Rail, Rail));
	}

	for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
	{
		NewInstancedPiece(*FString::Printf(TEXT("PropsFlown%dClamps"), Batten), Carrier(ECarrier::FlownBatten, Batten), StageAssets::FixtureClampMesh, Clamps(ECarrier::FlownBatten, Batten));
	}

	NewMeshPiece(TEXT("Rigging"), *this, StageAssets::PropsRiggingMesh);

	const TArray<PropsLayout::FTrussPlacement> MountTrusses = PropsLayout::MountTrusses();

	for (int32 Truss = 0; Truss < MountTrusses.Num(); ++Truss)
	{
		NewMeshPiece(*FString::Printf(TEXT("MountTruss%d"), Truss), *this, StageAssets::TrussMesh(MountTrusses[Truss].Type), MountTrusses[Truss].Placement);
	}

	// The front of the stage and the effect devices.
	TArray<FVector> Leads;

	for (const int32 Slot : PropsLayout::ApronSlots())
	{
		Leads.Add(FVector(PropsLayout::ApronPitch * Slot, 0.0, 0.0));
	}

	NewMeshPiece(TEXT("FrontOfStage"), *this, StageAssets::FrontOfStageMesh);
	NewMeshPiece(TEXT("RiserTrim"), *this, StageAssets::RiserTrimMesh);
	NewMeshPiece(TEXT("RiserEdgeLights"), *this, StageAssets::RiserEdgeLightsMesh);
	NewInstancedPiece(TEXT("PitUnits"), *this, StageAssets::PitUnitMesh, Placements(PropsLayout::PitUnits()));
	NewInstancedPiece(TEXT("Barricades"), *this, StageAssets::BarricadeMesh, Placements(PropsLayout::Barricades()));
	NewInstancedPiece(TEXT("ApronLeads"), *this, StageAssets::ApronLeadMesh, Placements(Leads));
	NewInstancedPiece(TEXT("Co2Nozzles"), *this, StageAssets::Co2NozzleMesh, Placements(PropsLayout::Co2Nozzles()));
	NewInstancedPiece(TEXT("PyroJets"), *this, StageAssets::PyroJetMesh, Placements(PropsLayout::PyroJets()));
	NewInstancedPiece(PropsLayout::LaserProjectorsPiece, *this, StageAssets::LaserProjectorMesh, PropsLayout::LaserProjectors());

	// The booth set.
	const TArray<FTransform> Players = PropsLayout::BoothPlayers();
	TArray<FTransform> OuterPlayers;

	for (int32 Player = 0; Player < Players.Num(); ++Player)
	{
		if (PropsLayout::IsOuterPlayer(Player))
		{
			OuterPlayers.Add(Players[Player]);
		}
	}

	NewMeshPiece(TEXT("Booth"), *this, StageAssets::BoothMesh);
	NewMeshPiece(TEXT("BoothBlocks"), *this, StageAssets::BoothBlocksMesh);
	NewMeshPiece(TEXT("Skirt"), *this, StageAssets::BoothSkirtMesh);
	NewInstancedPiece(TEXT("Players"), *this, StageAssets::BoothPlayerMesh, Players);
	NewInstancedPiece(TEXT("PlayerRails"), *this, StageAssets::BoothPlayerRailsMesh, OuterPlayers);
	NewInstancedPiece(TEXT("MonitorCabinets"), *this, StageAssets::MonitorCabinetMesh, PropsLayout::MonitorCabinets());
}

void UPerihelionPropsPart::BeginPlay()
{
	Super::BeginPlay();

	if (!FParse::Param(FCommandLine::Get(), TEXT("PropsPreviewFixtures")))
	{
		return;
	}

	// At rest the standing fixtures look a little up toward the audience and the hung ones straight down.
	TArray<FTransform> Bases;
	TArray<FTransform> Heads;

	for (const FRigFixture& Fixture : RigLayout::Fixtures())
	{
		const bool bIsHung = Fixture.Mounting == EMounting::Hung;
		const FTransform Base(bIsHung ? Hung : FQuat::Identity, Fixture.PlanPosition);
		Bases.Add(Base);
		Heads.Add(FTransform(PlanTurn(FVector::XAxisVector, bIsHung ? -90.0 : -20.0)) * Base);
	}

	NewInstancedPiece(TEXT("PreviewBases"), *this, StageAssets::FixtureBaseMesh, Bases);
	NewInstancedPiece(TEXT("PreviewYokes"), *this, StageAssets::FixtureForkMesh, Bases);
	NewInstancedPiece(TEXT("PreviewHeads"), *this, StageAssets::FixtureBodyMesh, Heads);
}

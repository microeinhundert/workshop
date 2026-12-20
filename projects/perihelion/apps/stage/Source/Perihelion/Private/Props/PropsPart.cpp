#include "Props/PropsPart.h"

#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

#include "PropsLayout.h"
#include "ShowFrame.h"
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
	bIsSoloShown.Reset();
	StageRoot = &NewRoot(TEXT("PropsStage"), *this, FTransform::Identity);
	SoloRoot = &NewRoot(TEXT("PropsSolo"), *this, FTransform(PropsLayout::SoloSetOrigin));

	// The fixtures' mounts: pads under the standing ones, clamps over the hung ones, on the stage and on each carrier, the ladders' steel and masts.
	NewInstancedPiece(TEXT("BasePads"), *StageRoot, StageAssets::FixtureBasePadMesh, Placements(PropsLayout::BasePads()));
	NewInstancedPiece(TEXT("StageClamps"), *StageRoot, StageAssets::FixtureClampMesh, Clamps(ECarrier::Fixed, 0));

	for (int32 Rail = 0; Rail < RailCount; ++Rail)
	{
		NewInstancedPiece(*FString::Printf(TEXT("PropsRail%dClamps"), Rail), Carrier(ECarrier::Rail, Rail), StageAssets::FixtureClampMesh, Clamps(ECarrier::Rail, Rail));
	}

	for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
	{
		NewInstancedPiece(*FString::Printf(TEXT("PropsFlown%dClamps"), Batten), Carrier(ECarrier::FlownBatten, Batten), StageAssets::FixtureClampMesh, Clamps(ECarrier::FlownBatten, Batten));
	}

	NewMeshPiece(TEXT("Rigging"), *StageRoot, StageAssets::PropsRiggingMesh);

	const TArray<PropsLayout::FTrussPlacement> MountTrusses = PropsLayout::MountTrusses();

	for (int32 Truss = 0; Truss < MountTrusses.Num(); ++Truss)
	{
		NewMeshPiece(*FString::Printf(TEXT("MountTruss%d"), Truss), *StageRoot, StageAssets::TrussMesh(MountTrusses[Truss].Type), MountTrusses[Truss].Placement);
	}

	// The front of the stage and the effect devices.
	TArray<FVector> Leads;

	for (const int32 Slot : PropsLayout::ApronSlots())
	{
		Leads.Add(FVector(PropsLayout::ApronPitch * Slot, 0.0, 0.0));
	}

	NewMeshPiece(TEXT("FrontOfStage"), *StageRoot, StageAssets::FrontOfStageMesh);
	NewMeshPiece(TEXT("RiserTrim"), *StageRoot, StageAssets::RiserTrimMesh);
	NewMeshPiece(TEXT("RiserEdgeLights"), *StageRoot, StageAssets::RiserEdgeLightsMesh);
	NewInstancedPiece(TEXT("PitUnits"), *StageRoot, StageAssets::PitUnitMesh, Placements(PropsLayout::PitUnits()));
	NewInstancedPiece(TEXT("Barricades"), *StageRoot, StageAssets::BarricadeMesh, Placements(PropsLayout::Barricades()));
	NewInstancedPiece(TEXT("ApronLeads"), *StageRoot, StageAssets::ApronLeadMesh, Placements(Leads));
	NewInstancedPiece(TEXT("Co2Nozzles"), *StageRoot, StageAssets::Co2NozzleMesh, Placements(PropsLayout::Co2Nozzles()));
	NewInstancedPiece(TEXT("PyroJets"), *StageRoot, StageAssets::PyroJetMesh, Placements(PropsLayout::PyroJets()));
	NewInstancedPiece(TEXT("LaserProjectors"), *StageRoot, StageAssets::LaserProjectorMesh, Placements(PropsLayout::LaserProjectors()));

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

	NewMeshPiece(TEXT("Booth"), *StageRoot, StageAssets::BoothMesh);
	NewMeshPiece(TEXT("BoothBlocks"), *StageRoot, StageAssets::BoothBlocksMesh);
	NewMeshPiece(TEXT("Skirt"), *StageRoot, StageAssets::BoothSkirtMesh);
	NewInstancedPiece(TEXT("Players"), *StageRoot, StageAssets::BoothPlayerMesh, Players);
	NewInstancedPiece(TEXT("PlayerRails"), *StageRoot, StageAssets::BoothPlayerRailsMesh, OuterPlayers);
	NewInstancedPiece(TEXT("MonitorCabinets"), *StageRoot, StageAssets::MonitorCabinetMesh, PropsLayout::MonitorCabinets());

	// The solo view's set: its deck, its trusses, its steel and its fixture, pointing down at rest.
	const FTransform Fixture = PropsLayout::SoloFixture();
	NewMeshPiece(TEXT("SoloDeck"), *SoloRoot, StageAssets::SoloDeckMesh);
	NewMeshPiece(TEXT("SoloSteel"), *SoloRoot, StageAssets::SoloSetMesh, PropsLayout::SoloBar());
	NewMeshPiece(TEXT("SoloClamp"), *SoloRoot, StageAssets::FixtureClampMesh, FTransform(Hung, FVector(0.0, -RigLayout::HangDrop, 0.0)) * PropsLayout::SoloBar());
	NewMeshPiece(TEXT("SoloBase"), *SoloRoot, StageAssets::FixtureBaseMesh, Fixture);
	NewMeshPiece(TEXT("SoloYoke"), *SoloRoot, StageAssets::FixtureForkMesh, Fixture);
	NewMeshPiece(TEXT("SoloHead"), *SoloRoot, StageAssets::FixtureBodyMesh, FTransform(PlanTurn(FVector::XAxisVector, -90.0)) * Fixture);

	const TArray<PropsLayout::FTrussPlacement> SoloTrusses = PropsLayout::SoloTrusses();

	for (int32 Truss = 0; Truss < SoloTrusses.Num(); ++Truss)
	{
		NewMeshPiece(*FString::Printf(TEXT("SoloTruss%d"), Truss), *SoloRoot, StageAssets::TrussMesh(SoloTrusses[Truss].Type), SoloTrusses[Truss].Placement);
	}

	SoloRoot->SetVisibility(false, true);
}

void UPerihelionPropsPart::ShowFrame(const FShowFrame& Frame)
{
	if (!bIsSoloShown.IsSet() || *bIsSoloShown != Frame.Show.bIsSolo)
	{
		bIsSoloShown = Frame.Show.bIsSolo;
		StageRoot->SetVisibility(!Frame.Show.bIsSolo, true);
		SoloRoot->SetVisibility(Frame.Show.bIsSolo, true);
	}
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

	NewInstancedPiece(TEXT("PreviewBases"), *StageRoot, StageAssets::FixtureBaseMesh, Bases);
	NewInstancedPiece(TEXT("PreviewYokes"), *StageRoot, StageAssets::FixtureForkMesh, Bases);
	NewInstancedPiece(TEXT("PreviewHeads"), *StageRoot, StageAssets::FixtureBodyMesh, Heads);
}

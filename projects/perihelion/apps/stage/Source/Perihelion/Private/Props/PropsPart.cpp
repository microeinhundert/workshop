#include "Props/PropsPart.h"

#include "Components/SpotLightComponent.h"
#include "Engine/Scene.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

#include "ConfettiCannons.h"
#include "FrontOfHouse.h"
#include "PropsLayout.h"
#include "StageAssets.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;
	using StageSpace::PlanTurn;

	/**
	 * How far in front of a desk lamp's middle its light leaves it, metres: clear of its own head.
	 */
	constexpr double LampLength = 0.04;

	/**
	 * How far a desk lamp's light is followed, metres: past that it is under a hundredth of the hall's darkest light.
	 */
	constexpr double LampReach = 12.0;

	/**
	 * A hung fixture's frame: the upright one turned 180 degrees about z.
	 */
	const FQuat Hung = PlanTurn(FVector::ZAxisVector, 180.0);

	/**
	 * Placements at positions, all turned alike.
	 */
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

	/**
	 * The smoke machines of a class where they stand, each turned the way it blows.
	 */
	TArray<FTransform> SmokeMachinesOf(const SmokeMachines::EKind Kind)
	{
		TArray<FTransform> Result;

		for (const SmokeMachines::FMachine& Machine : PropsLayout::SmokeMachines())
		{
			if (Machine.Kind == Kind)
			{
				Result.Add(FTransform(PlanTurn(FVector::YAxisVector, Machine.YawDegrees), Machine.Foot));
			}
		}

		return Result;
	}

	/**
	 * The clamps of the fixtures one carrier holds, in its frame.
	 */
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
	// The fixtures' mounts: pads under the standing ones, clamps over the hung
	// ones, on the stage and on each carrier, the ladders' steel and masts.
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
	NewInstancedPiece(TEXT("VerticalFoggers"), *this, StageAssets::VerticalFoggerMesh, SmokeMachinesOf(SmokeMachines::EKind::VerticalFogger));
	NewInstancedPiece(TEXT("FanGenerators"), *this, StageAssets::FanGeneratorMesh, SmokeMachinesOf(SmokeMachines::EKind::FanGenerator));
	NewInstancedPiece(TEXT("FogMachines"), *this, StageAssets::FogMachineMesh, SmokeMachinesOf(SmokeMachines::EKind::FogMachine));
	NewInstancedPiece(TEXT("ConfettiCannons"), *this, StageAssets::ConfettiCannonMesh, Placements(ConfettiCannons::Cannons()));
	NewInstancedPiece(PropsLayout::LaserProjectorsPiece, *this, StageAssets::LaserProjectorMesh, PropsLayout::LaserProjectors());

	// The front-of-house position in the audience, with its lamps' light on the desks and the hands over them.
	NewMeshPiece(TEXT("FrontOfHouse"), *this, StageAssets::FrontOfHouseMesh);
	NewInstancedPiece(TEXT("FrontOfHouseBarriers"), *this, StageAssets::BarricadeMesh, FrontOfHouse::Barriers());
	const TArray<FrontOfHouse::FDeskLamp> Lamps = FrontOfHouse::Lamps();

	for (int32 Index = 0; Index < Lamps.Num(); ++Index)
	{
		USpotLightComponent& Light = NewPiece<USpotLightComponent>(*FString::Printf(TEXT("FrontOfHouseLamp%d"), Index), *this);
		Light.SetRelativeLocationAndRotation(StageSpace::Position(Lamps[Index].Head + LampLength * Lamps[Index].Beam), StageSpace::Direction(Lamps[Index].Beam).ToOrientationQuat());
		Light.SetIntensityUnits(ELightUnits::Candelas);
		Light.SetIntensity(static_cast<float>(FrontOfHouse::LampCandelas * FrontOfHouse::LampShare));
		Light.SetUseTemperature(true);
		Light.SetTemperature(static_cast<float>(FrontOfHouse::LampKelvin));
		Light.SetInnerConeAngle(20.0f);
		Light.SetOuterConeAngle(60.0f);
		Light.SetAttenuationRadius(LampReach * StageSpace::CentimetresPerMetre);
		Light.SetVolumetricScatteringIntensity(0.0f);
	}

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

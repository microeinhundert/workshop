#include "Props/PropsMeshes.h"

#include "Perihelion/Private/Props/PropsAssets.h"
#include "Props/BoothMeshes.h"
#include "Props/DeviceMeshes.h"
#include "Props/FixtureMeshes.h"
#include "Props/FrontOfStageMeshes.h"
#include "Props/MountMeshes.h"
#include "Props/SoloSetMeshes.h"
#include "StageAssets.h"

namespace Perihelion::PropsMeshes
{
	namespace
	{
		/** A solid mesh that Nanite reduces as it sees fit. */
		constexpr FMeshAssetSettings Solid{.bIsNanite = true, .bKeepsEveryTriangle = false};

		/** A mesh with rods, cables or bars a few centimetres thin, whose fallback (which ray tracing reads) keeps every triangle so none drops out of shadows and reflections. */
		constexpr FMeshAssetSettings Thin{.bIsNanite = true, .bKeepsEveryTriangle = true};

		/** One slot drawn with a material named as `StageAssets` names it. */
		TArray<FMeshSlot> Plain(const TCHAR* Slot, const TCHAR* Material)
		{
			return {{.Slot = FName(Slot), .Material = Material}};
		}
	}

	TArray<FPropsMesh> Catalogue()
	{
		const TArray<FMeshSlot> Finishes = MeshAssetWriter::FinishSlots();

		return {
			{.Name = StageAssets::FixtureBaseMesh, .Slots = Finishes, .Settings = Solid, .Model = &FixtureMeshes::Base},
			{.Name = StageAssets::FixtureForkMesh, .Slots = Finishes, .Settings = Solid, .Model = &FixtureMeshes::Yoke},
			{.Name = StageAssets::FixtureBodyMesh, .Slots = Finishes, .Settings = Solid, .Model = &FixtureMeshes::Head},
			{.Name = StageAssets::FixtureClampMesh, .Slots = Finishes, .Settings = Thin, .Model = &FixtureMeshes::Clamp},
			{.Name = PropsAssets::BasePadMesh, .Slots = Finishes, .Settings = Solid, .Model = &FixtureMeshes::BasePad},
			{.Name = StageAssets::LaserProjectorMesh, .Slots = Finishes, .Settings = Solid, .Model = &DeviceMeshes::LaserProjector},
			{.Name = StageAssets::Co2NozzleMesh, .Slots = Finishes, .Settings = Solid, .Model = &DeviceMeshes::Co2Nozzle},
			{.Name = StageAssets::PyroJetMesh, .Slots = Finishes, .Settings = Solid, .Model = &DeviceMeshes::PyroJet},
			{.Name = PropsAssets::PitUnitMesh, .Slots = Finishes, .Settings = Solid, .Model = &FrontOfStageMeshes::PitUnit},
			{.Name = PropsAssets::BarricadeMesh, .Slots = Finishes, .Settings = Thin, .Model = &FrontOfStageMeshes::Barricade},
			{.Name = PropsAssets::ApronLeadMesh, .Slots = Finishes, .Settings = Thin, .Model = &FrontOfStageMeshes::ApronLead},
			{.Name = StageAssets::FrontOfStageMesh, .Slots = Finishes, .Settings = Thin, .Model = &FrontOfStageMeshes::FrontOfStage},
			{.Name = PropsAssets::RiserTrimMesh, .Slots = Plain(TEXT("Black"), StageAssets::BlackMaterial), .Settings = Solid, .Model = &FrontOfStageMeshes::RiserTrim},
			{.Name = PropsAssets::RiserEdgeLightsMesh, .Slots = Plain(TEXT("EdgeLight"), StageAssets::EdgeLightMaterial), .Settings = Solid, .Model = &FrontOfStageMeshes::RiserEdgeLights},
			{.Name = PropsAssets::PlayerMesh, .Slots = Finishes, .Settings = Solid, .Model = &BoothMeshes::Player},
			{.Name = PropsAssets::PlayerRailsMesh, .Slots = Finishes, .Settings = Solid, .Model = &BoothMeshes::PlayerRails},
			{.Name = PropsAssets::MonitorCabinetMesh, .Slots = Finishes, .Settings = Solid, .Model = &BoothMeshes::MonitorCabinet},
			{.Name = StageAssets::BoothMesh, .Slots = Finishes, .Settings = Thin, .Model = &BoothMeshes::Booth},
			{.Name = PropsAssets::BoothBlocksMesh, .Slots = {{.Slot = TEXT("Black"), .Material = StageAssets::BlackMaterial}, {.Slot = TEXT("Worktop"), .Material = StageAssets::WorktopMaterial}}, .Settings = Solid, .Model = &BoothMeshes::BoothBlocks},
			{.Name = PropsAssets::SkirtMesh, .Slots = Plain(TEXT("Fabric"), StageAssets::FabricMaterial), .Settings = Solid, .Model = &BoothMeshes::Skirt},
			{.Name = PropsAssets::RiggingMesh, .Slots = Plain(TEXT("Rig"), StageAssets::RigMaterial), .Settings = Thin, .Model = &MountMeshes::Rigging},
			{.Name = StageAssets::SoloSetMesh, .Slots = {{.Slot = TEXT("Black"), .Material = StageAssets::BlackMaterial}, {.Slot = TEXT("Metal"), .Material = StageAssets::MetalMaterial}}, .Settings = Solid, .Model = &SoloSetMeshes::Steel},
			// The solo deck is a plane its floor material may shade with screen derivatives, which Nanite does not serve, so it stays an ordinary mesh.
			{.Name = PropsAssets::SoloDeckMesh, .Slots = Plain(TEXT("Floor"), StageAssets::FloorMaterial), .Settings = {.bIsNanite = false}, .Model = &SoloSetMeshes::Deck},
		};
	}
}

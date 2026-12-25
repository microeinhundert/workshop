#include "Props/PropsMeshes.h"

#include "Kernel/MeshAssetWriter.h"
#include "Props/BoothMeshes.h"
#include "Props/ConfettiCannonMesh.h"
#include "Props/DeviceMeshes.h"
#include "Props/FixtureMeshes.h"
#include "Props/FrontOfHouseMeshes.h"
#include "Props/FrontOfStageMeshes.h"
#include "Props/MountMeshes.h"
#include "Props/PixelTubeMesh.h"
#include "Props/SmokeMachineMeshes.h"
#include "Props/StrobeMesh.h"
#include "StageAssets.h"

namespace Perihelion::PropsMeshes
{
	TArray<FPlanMesh> Catalogue()
	{
		using namespace MeshAssetWriter;

		const TArray<FMeshSlot> Finishes = FinishSlots();

		return {
			{.Name = StageAssets::FixtureBaseMesh, .Slots = Finishes, .Settings = Solid, .Model = &FixtureMeshes::Base},
			{.Name = StageAssets::FixtureForkMesh, .Slots = Finishes, .Settings = Solid, .Model = &FixtureMeshes::Yoke},
			{.Name = StageAssets::FixtureBodyMesh, .Slots = Finishes, .Settings = Solid, .Model = &FixtureMeshes::Head},
			{.Name = StageAssets::FixtureClampMesh, .Slots = Finishes, .Settings = Thin, .Model = &FixtureMeshes::Clamp},
			{.Name = StageAssets::FixtureBasePadMesh, .Slots = Finishes, .Settings = Solid, .Model = &FixtureMeshes::BasePad},
			{.Name = StageAssets::LaserProjectorMesh, .Slots = Finishes, .Settings = Solid, .Model = &DeviceMeshes::LaserProjector},
			{.Name = StageAssets::Co2NozzleMesh, .Slots = Finishes, .Settings = Solid, .Model = &DeviceMeshes::Co2Nozzle},
			{.Name = StageAssets::PyroJetMesh, .Slots = Finishes, .Settings = Solid, .Model = &DeviceMeshes::PyroJet},
			{.Name = StageAssets::VerticalFoggerMesh, .Slots = Finishes, .Settings = Solid, .Model = &SmokeMachineMeshes::VerticalFogger},
			{.Name = StageAssets::FanGeneratorMesh, .Slots = Finishes, .Settings = Solid, .Model = &SmokeMachineMeshes::FanGenerator},
			{.Name = StageAssets::FogMachineMesh, .Slots = Finishes, .Settings = Solid, .Model = &SmokeMachineMeshes::FogMachine},
			{.Name = StageAssets::ConfettiCannonMesh, .Slots = Finishes, .Settings = Solid, .Model = &ConfettiCannonMesh::Cannon},
			{.Name = StageAssets::StrobeMesh, .Slots = Finishes, .Settings = Thin, .Model = &StrobeMesh::Body},
			{.Name = StageAssets::StrobeFaceMesh, .Slots = {MaterialSlot(StageAssets::StrobeFaceMaterial)}, .Settings = NotNanite, .Model = &StrobeMesh::Face},
			{.Name = StageAssets::PixelTubeMesh, .Slots = Finishes, .Settings = Thin, .Model = &PixelTubeMesh::Body},
			{.Name = StageAssets::PixelTubeFaceMesh, .Slots = {MaterialSlot(StageAssets::PixelTubeFaceMaterial)}, .Settings = NotNanite, .Model = &PixelTubeMesh::Face},
			{.Name = StageAssets::PitUnitMesh, .Slots = Finishes, .Settings = Solid, .Model = &FrontOfStageMeshes::PitUnit},
			{.Name = StageAssets::BarricadeMesh, .Slots = Finishes, .Settings = Thin, .Model = &FrontOfStageMeshes::Barricade},
			{.Name = StageAssets::FrontOfHouseMesh, .Slots = Finishes, .Settings = Solid, .Model = &FrontOfHouseMeshes::FrontOfHouse},
			{.Name = StageAssets::ApronLeadMesh, .Slots = Finishes, .Settings = Thin, .Model = &FrontOfStageMeshes::ApronLead},
			{.Name = StageAssets::FrontOfStageMesh, .Slots = Finishes, .Settings = Solid, .Model = &FrontOfStageMeshes::FrontOfStage},
			{.Name = StageAssets::RiserTrimMesh, .Slots = {MaterialSlot(StageAssets::BlackMaterial)}, .Settings = Solid, .Model = &FrontOfStageMeshes::RiserTrim},
			{.Name = StageAssets::RiserEdgeLightsMesh, .Slots = {MaterialSlot(StageAssets::EdgeLightMaterial)}, .Settings = NotNanite, .Model = &FrontOfStageMeshes::RiserEdgeLights},
			{.Name = StageAssets::BoothPlayerMesh, .Slots = Finishes, .Settings = Solid, .Model = &BoothMeshes::Player},
			{.Name = StageAssets::BoothPlayerRailsMesh, .Slots = Finishes, .Settings = Solid, .Model = &BoothMeshes::PlayerRails},
			{.Name = StageAssets::MonitorCabinetMesh, .Slots = Finishes, .Settings = Solid, .Model = &BoothMeshes::MonitorCabinet},
			{.Name = StageAssets::BoothMesh, .Slots = Finishes, .Settings = Solid, .Model = &BoothMeshes::Booth},
			{.Name = StageAssets::BoothBlocksMesh, .Slots = {MaterialSlot(StageAssets::BlackMaterial), MaterialSlot(StageAssets::WorktopMaterial)}, .Settings = Solid, .Model = &BoothMeshes::BoothBlocks},
			{.Name = StageAssets::BoothSkirtMesh, .Slots = {MaterialSlot(StageAssets::FabricMaterial)}, .Settings = Solid, .Model = &BoothMeshes::Skirt},
			{.Name = StageAssets::PropsRiggingMesh, .Slots = {MaterialSlot(StageAssets::RigMaterial)}, .Settings = Thin, .Model = &MountMeshes::Rigging},
		};
	}
}

#include "Venue/VenueMeshes.h"

#include "Kernel/MeshAssetWriter.h"
#include "StageAssets.h"
#include "Venue/VenueModels.h"

namespace Perihelion::VenueMeshes
{
	TArray<FPlanMesh> Catalogue()
	{
		using namespace MeshAssetWriter;

		const TArray<FMeshSlot> Finishes = FinishSlots();
		TArray<FPlanMesh> Meshes;

		for (const VenueLayout::FTrussType& Type : VenueLayout::TrussTypes())
		{
			Meshes.Add({.Name = StageAssets::TrussMesh(Type), .Slots = Finishes, .Settings = Thin, .Model = [Type] {
				return VenueModels::Truss(Type);
			}});
		}

		Meshes.Append({
			{.Name = StageAssets::CableMesh, .Slots = Finishes, .Settings = Thin, .Model = &VenueModels::Cable},
			{.Name = StageAssets::SteelMesh, .Slots = Finishes, .Settings = Thin, .Model = &VenueModels::Steel},
			{.Name = StageAssets::FramesMesh, .Slots = Finishes, .Settings = Thin, .Model = &VenueModels::Frames},
			{.Name = StageAssets::RailStripMesh, .Slots = Finishes, .Settings = Thin, .Model = &VenueModels::RailStrip},
			{.Name = StageAssets::BattenMesh, .Slots = Finishes, .Settings = Thin, .Model = &VenueModels::Batten},
			{.Name = StageAssets::PaCabinetMesh, .Slots = Finishes, .Settings = Solid, .Model = &VenueModels::PaCabinet},
			{.Name = StageAssets::PaRiggingMesh, .Slots = Finishes, .Settings = Thin, .Model = &VenueModels::PaRigging},
			{.Name = StageAssets::HallMesh,
				.Slots = {MaterialSlot(StageAssets::FloorMaterial), MaterialSlot(StageAssets::WallMaterial), MaterialSlot(StageAssets::CeilingMaterial), MaterialSlot(StageAssets::BlackMaterial)},
				.Settings = Solid,
				.Model = &VenueModels::Hall},
			{.Name = StageAssets::PlatformMesh, .Slots = {MaterialSlot(StageAssets::BlackMaterial), MaterialSlot(StageAssets::DeckMaterial), MaterialSlot(StageAssets::RubberMaterial)}, .Settings = Solid, .Model = &VenueModels::Platform},
			{.Name = StageAssets::RoofGirderMesh, .Slots = Finishes, .Settings = Solid, .Model = &VenueModels::RoofGirder},
			{.Name = StageAssets::RoofBraceMesh, .Slots = Finishes, .Settings = Thin, .Model = &VenueModels::RoofBrace},
			{.Name = StageAssets::WallColumnMesh, .Slots = Finishes, .Settings = Solid, .Model = &VenueModels::WallColumn},
			{.Name = StageAssets::BaffleMesh, .Slots = {MaterialSlot(StageAssets::BaffleMaterial)}, .Settings = Thin, .Model = &VenueModels::Baffle},
			{.Name = StageAssets::ScreensMesh,
				.Slots = {MaterialSlot(StageAssets::LedMaterial), MaterialSlot(StageAssets::StripMaterial), MaterialSlot(StageAssets::SpineLedMaterial), MaterialSlot(StageAssets::CanopyMaterial), MaterialSlot(StageAssets::ExitSignMaterial)},
				.Settings = NotNanite,
				.Model = &VenueModels::Screens},
			{.Name = StageAssets::RailScreenMesh, .Slots = {MaterialSlot(StageAssets::LedMaterial)}, .Settings = NotNanite, .Model = &VenueModels::RailScreen},
			{.Name = StageAssets::BattenScreenMesh, .Slots = {MaterialSlot(StageAssets::LedMaterial)}, .Settings = NotNanite, .Model = &VenueModels::BattenScreen},
		});

		return Meshes;
	}
}

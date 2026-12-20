#include "Venue/VenueMeshes.h"

#include "Perihelion/Private/Venue/VenueAssets.h"
#include "StageAssets.h"
#include "Venue/VenueModels.h"

namespace Perihelion::VenueMeshes
{
	TArray<FVenueMesh> All()
	{
		TArray<FVenueMesh> Meshes;

		for (const VenueLayout::FTrussType& Type : VenueLayout::TrussTypes())
		{
			Meshes.Add({.Name = VenueAssets::TrussMesh(Type), .Surface = ESurface::Thin, .Model = [Type] {
				return VenueModels::Truss(Type);
			}});
		}

		Meshes.Append({
			{.Name = StageAssets::CableMesh, .Surface = ESurface::Thin, .Model = &VenueModels::Cable},
			{.Name = StageAssets::SteelMesh, .Surface = ESurface::Thin, .Model = &VenueModels::Steel},
			{.Name = StageAssets::FramesMesh, .Surface = ESurface::Thin, .Model = &VenueModels::Frames},
			{.Name = StageAssets::RailStripMesh, .Surface = ESurface::Thin, .Model = &VenueModels::RailStrip},
			{.Name = StageAssets::BattenMesh, .Surface = ESurface::Thin, .Model = &VenueModels::Batten},
			{.Name = StageAssets::PaCabinetMesh, .Surface = ESurface::Solid, .Model = &VenueModels::PaCabinet},
			{.Name = StageAssets::PaRiggingMesh, .Surface = ESurface::Thin, .Model = &VenueModels::PaRigging},
			{.Name = StageAssets::HallMesh, .Surface = ESurface::Solid, .Model = &VenueModels::Hall},
			{.Name = StageAssets::PlatformMesh, .Surface = ESurface::Solid, .Model = &VenueModels::Platform},
			{.Name = VenueAssets::RoofGirderMesh, .Surface = ESurface::Solid, .Model = &VenueModels::RoofGirder},
			{.Name = VenueAssets::RoofBraceMesh, .Surface = ESurface::Thin, .Model = &VenueModels::RoofBrace},
			{.Name = VenueAssets::WallColumnMesh, .Surface = ESurface::Solid, .Model = &VenueModels::WallColumn},
			{.Name = StageAssets::BafflesMesh, .Surface = ESurface::Thin, .Model = &VenueModels::Baffles},
			{.Name = VenueAssets::ScreensMesh, .Surface = ESurface::Emissive, .Model = &VenueModels::Screens},
			{.Name = VenueAssets::RailScreenMesh, .Surface = ESurface::Emissive, .Model = &VenueModels::RailScreen},
			{.Name = VenueAssets::BattenScreenMesh, .Surface = ESurface::Emissive, .Model = &VenueModels::BattenScreen},
		});

		return Meshes;
	}

	FMeshAssetSettings Settings(const ESurface Surface)
	{
		switch (Surface)
		{
			case ESurface::Solid:
				return {};
			case ESurface::Thin:
				return {.bKeepsEveryTriangle = true};
			case ESurface::Emissive:
				return {.bIsNanite = false};
		}

		checkNoEntry();

		return {};
	}
}

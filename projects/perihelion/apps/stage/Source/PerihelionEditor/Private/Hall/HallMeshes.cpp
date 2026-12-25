#include "Hall/HallMeshes.h"

#include "Hall/HallModels.h"
#include "Kernel/MeshAssetWriter.h"
#include "StageAssets.h"

namespace Perihelion::HallMeshes
{
	namespace
	{
		/**
		 * The seats' setting: ray tracing sees a row within a centimetre, its shells and not what holds them.
		 */
		constexpr FMeshAssetSettings SeatRows{.RayTracingError = 0.01};

		/**
		 * The hall's slots, by `HallModels::ESurface`.
		 */
		TArray<FMeshSlot> Slots()
		{
			TArray<FMeshSlot> All;

			for (const TCHAR* const Material :
				{StageAssets::RoofSteelMaterial, StageAssets::CeilingMaterial, StageAssets::LinerMaterial, StageAssets::ConcreteMaterial, StageAssets::TerraceMaterial, StageAssets::WallMaterial, StageAssets::BaffleMaterial, StageAssets::ZincMaterial,
					StageAssets::BlackMaterial, StageAssets::SeatMaterial, StageAssets::DoorMaterial, StageAssets::StepLensMaterial, StageAssets::LampLensMaterial, StageAssets::DoorPaneMaterial, StageAssets::ControlRoomScreenMaterial})
			{
				All.Add(MeshAssetWriter::MaterialSlot(Material));
			}

			check(All.Num() == HallModels::SurfaceCount);

			return All;
		}
	}

	TArray<FPlanMesh> Catalogue()
	{
		using namespace HallLayout;
		using namespace MeshAssetWriter;

		// How high the walls behind the balconies reach over their fascias' middles: to the walkway above, or to the
		// upper tier's rows.
		constexpr double UnderBalcony = 4.57;
		constexpr double UnderTier = 6.5;
		constexpr int32 RowSeats = 13;
		constexpr int32 ShortRowSeats = 4;
		TArray<FPlanMesh> Meshes;

		/**
		 * Adds a mesh to the catalogue.
		 */
		const auto Add = [&Meshes, All = Slots()](const FString& Name, const FMeshAssetSettings& Settings, TFunction<FPlanModel()> Model) {
			Meshes.Add({.Name = Name, .Slots = All, .Settings = Settings, .Model = MoveTemp(Model)});
		};

		Add(StageAssets::MainTrussMesh, Thin, &HallModels::MainTruss);
		Add(StageAssets::RiggingBeamMesh, Thin, &HallModels::RiggingBeam);
		Add(StageAssets::TrussBraceMesh, Thin, &HallModels::TrussBrace);
		Add(StageAssets::ChordBraceMesh, Thin, &HallModels::ChordBrace);
		Add(StageAssets::PurlinMesh, Thin, &HallModels::Purlin);
		Add(StageAssets::RoofDeckMesh, Thin, &HallModels::RoofDeck);
		Add(StageAssets::RoofVentMesh, Thin, &HallModels::RoofVent);
		Add(StageAssets::HallColumnMesh, Thin, &HallModels::HallColumn);
		Add(StageAssets::GablePostMesh, Thin, &HallModels::GablePost);
		Add(StageAssets::OuterWallMesh, Thin, &HallModels::WallSheet);
		Add(StageAssets::CatwalkMesh, Thin, [] {
			return HallModels::Catwalk(false, false);
		});
		Add(StageAssets::CatwalkCrossingMesh, Thin, [] {
			return HallModels::Catwalk(true, true);
		});
		Add(StageAssets::CatwalkTurnMesh(1), Thin, [] {
			return HallModels::Catwalk(true, false);
		});
		Add(StageAssets::CatwalkTurnMesh(-1), Thin, [] {
			return HallModels::Catwalk(false, true);
		});
		Add(StageAssets::CatwalkEndMesh, Thin, &HallModels::CatwalkEnd);
		Add(StageAssets::ControlRoomMesh, Solid, &HallModels::ControlRoom);
		Meshes.Add({.Name = StageAssets::ControlRoomGlassMesh, .Slots = {MeshAssetWriter::MaterialSlot(StageAssets::ClearGlassMaterial)}, .Settings = NotNanite, .Model = &HallModels::ControlRoomGlass});
		Add(StageAssets::HouseLightMesh, Solid, &HallModels::HouseLight);
		Add(StageAssets::BalconyLightMesh, Solid, &HallModels::BalconyLight);
		Add(StageAssets::HouseLightLensMesh, NotNanite, &HallModels::HouseLightLens);
		Add(StageAssets::BalconyLightLensMesh, NotNanite, &HallModels::BalconyLightLens);

		for (const bool bIsBlack : {false, true})
		{
			const HallModels::ESurface Surface = bIsBlack ? HallModels::ESurface::Black : HallModels::ESurface::Zinc;
			Add(StageAssets::DuctMesh(bIsBlack), Solid, [Surface] {
				return HallModels::Duct(Surface);
			});
			Add(StageAssets::DuctNozzleMesh(bIsBlack), Solid, [Surface] {
				return HallModels::DuctNozzle(Surface);
			});
		}

		Add(StageAssets::SprinklerBranchMesh, Thin, &HallModels::SprinklerBranch);
		Add(StageAssets::BeamClampMesh, Thin, &HallModels::BeamClamp);
		Add(StageAssets::ChordBasketMesh, Thin, &HallModels::ChordBasket);
		Add(StageAssets::DrapeTrackMesh, Thin, &HallModels::DrapeTrack);

		for (int32 Variant = 0; Variant < DrapeVariants; ++Variant)
		{
			Add(StageAssets::DrapeMesh(Variant), Solid, [Variant] {
				return HallModels::Drape(Variant);
			});
		}

		// Nanite would melt faces a finger high into their channels a few metres off.
		Add(StageAssets::BalconyStepLightsMesh, NotNanite, [] {
			return HallModels::StepLights(Balcony);
		});
		Add(StageAssets::TierStepLightsMesh, NotNanite, [] {
			return HallModels::StepLights(UpperTier);
		});
		Add(StageAssets::BalconyBayMesh, Thin, &HallModels::BalconyBay);
		Add(StageAssets::PortalBayMesh, Thin, &HallModels::PortalBay);
		Add(StageAssets::BalconyWallMesh, Solid, [] {
			return HallModels::BalconyWall(UnderBalcony, false);
		});
		Add(StageAssets::DoorwayWallMesh, Solid, [] {
			return HallModels::BalconyWall(UnderBalcony, true);
		});
		Add(StageAssets::TallDoorwayWallMesh, Solid, [] {
			return HallModels::BalconyWall(UnderTier, true);
		});
		Add(StageAssets::ConcourseMesh, Solid, &HallModels::Concourse);
		Add(StageAssets::ConcoursePanelMesh, NotNanite, &HallModels::ConcourseLight);
		Add(StageAssets::BalconyTallWallMesh, Solid, [] {
			return HallModels::BalconyWall(UnderTier, false);
		});
		Add(StageAssets::UpperTierBayMesh, Thin, [] {
			return HallModels::UpperTierBay(false);
		});
		Add(StageAssets::VomitoryBayMesh, Thin, [] {
			return HallModels::UpperTierBay(true);
		});
		Add(StageAssets::FloorWallBayMesh, Thin, [] {
			return HallModels::FloorWallBay({});
		});
		Add(StageAssets::FloorExitBayMesh, Thin, [] {
			return HallModels::FloorWallBay(0.0);
		});
		Add(StageAssets::RaisedExitBayMesh, Thin, [] {
			return HallModels::FloorWallBay(SideThreshold(SideExitBays - 1));
		});

		for (const int32 Side : {-1, 1})
		{
			Add(StageAssets::StairTowerMesh(Side), Thin, [Side] {
				return HallModels::StairTower(Side);
			});
		}

		Add(StageAssets::CornerCoreMesh, Solid, &HallModels::CornerCore);
		Add(StageAssets::SeatRowMesh, SeatRows, [] {
			return HallModels::SeatRow(RowSeats, 0.52);
		});
		Add(StageAssets::ShortSeatRowMesh, SeatRows, [] {
			return HallModels::SeatRow(ShortRowSeats, 0.5);
		});
		Add(StageAssets::ExitDoorMesh, Solid, [] {
			return HallModels::DoorSet(ExitWidth, 2, true);
		});
		Add(StageAssets::PortalDoorMesh, Solid, [] {
			return HallModels::DoorSet(PortalWidth, 4, true);
		});
		Add(StageAssets::BalconyDoorMesh, Solid, [] {
			return HallModels::DoorSet(AisleWidth, 1, false);
		});
		Add(StageAssets::ExitSignHousingMesh, Solid, &HallModels::ExitSignHousing);

		return Meshes;
	}
}

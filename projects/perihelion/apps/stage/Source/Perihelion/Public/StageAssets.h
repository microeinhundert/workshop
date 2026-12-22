#pragma once

#include "CoreMinimal.h"

#include "Finish.h"

namespace Perihelion::VenueLayout
{
	struct FTrussType;
}

/**
 * The names and paths of everything the Generator writes, shared by the editor's steps that write an asset and the
 * runtime parts that load it, so the two cannot drift apart. An asset lives at `/Game/Generated/<Kind>/<Name>` (its
 * package) with an object of the same name inside; the map at `/Game/Maps/Stage`. The names follow Unreal's prefixes:
 * `SM_` a static mesh, `M_` a material, `MI_` a material instance, `MPC_` a parameter collection, `T_` and `VT_` a
 * texture and a volume texture.
 */
namespace Perihelion::StageAssets
{
	/**
	 * The stage map's package.
	 */
	inline constexpr const TCHAR* MapPath = TEXT("/Game/Maps/Stage");

	/**
	 * The package of a generated static mesh, `/Game/Generated/Meshes/<Name>`.
	 */
	PERIHELION_API FString MeshPath(FStringView Name);

	/**
	 * The package of a generated material, material instance or parameter collection,
	 * `/Game/Generated/Materials/<Name>`.
	 */
	PERIHELION_API FString MaterialPath(FStringView Name);

	/**
	 * The package of a generated texture, `/Game/Generated/Textures/<Name>`.
	 */
	PERIHELION_API FString TexturePath(FStringView Name);

	/**
	 * The object path of the asset in a package, `<Package>.<Name>`, which `LoadObject` and soft references take.
	 */
	PERIHELION_API FString ObjectPath(FStringView PackagePath);

	/**
	 * The show's parameter collection (package A): the global show state every material reads.
	 */
	inline constexpr const TCHAR* ShowCollection = TEXT("MPC_Show");

	// The surface materials (package C).

	/**
	 * The finish material, parent of one instance per finish.
	 */
	inline constexpr const TCHAR* FinishMaterialParent = TEXT("M_Finish");

	/**
	 * The instance of the finish material for one finish, `MI_Finish_<Finish>`.
	 */
	PERIHELION_API FString FinishMaterial(EFinish Finish);

	/**
	 * The black of trusses, steel and cables, which the beams catch.
	 */
	inline constexpr const TCHAR* RigMaterial = TEXT("M_Rig");

	/**
	 * A plain near-black.
	 */
	inline constexpr const TCHAR* BlackMaterial = TEXT("M_Black");

	/**
	 * A plain dark blue-black.
	 */
	inline constexpr const TCHAR* DarkMaterial = TEXT("M_Dark");

	/**
	 * Every LED wall: the wall and its wings, the booth's panel and the rails' and flown battens' screens.
	 */
	inline constexpr const TCHAR* LedMaterial = TEXT("M_Led");

	/**
	 * The strips along the risers' edges.
	 */
	inline constexpr const TCHAR* EdgeLightMaterial = TEXT("M_EdgeLight");

	/**
	 * The balconies' strips.
	 */
	inline constexpr const TCHAR* StripMaterial = TEXT("M_Strip");

	/**
	 * The LED lines along the roof's spines.
	 */
	inline constexpr const TCHAR* SpineLedMaterial = TEXT("M_SpineLed");

	/**
	 * The roof's underside (the ceiling plane).
	 */
	inline constexpr const TCHAR* CeilingMaterial = TEXT("M_Ceiling");

	/**
	 * The washes' canopy strips.
	 */
	inline constexpr const TCHAR* CanopyMaterial = TEXT("M_Canopy");

	/**
	 * The wing baffles.
	 */
	inline constexpr const TCHAR* BaffleMaterial = TEXT("M_Baffle");

	/**
	 * The stage deck.
	 */
	inline constexpr const TCHAR* DeckMaterial = TEXT("M_Deck");

	/**
	 * The deck's rubber edges.
	 */
	inline constexpr const TCHAR* RubberMaterial = TEXT("M_Rubber");

	/**
	 * The hall's floor.
	 */
	inline constexpr const TCHAR* FloorMaterial = TEXT("M_Floor");

	/**
	 * The hall's side walls.
	 */
	inline constexpr const TCHAR* WallMaterial = TEXT("M_Wall");

	/**
	 * The booth's desk top.
	 */
	inline constexpr const TCHAR* WorktopMaterial = TEXT("M_Worktop");

	/**
	 * The solo set's metal.
	 */
	inline constexpr const TCHAR* MetalMaterial = TEXT("M_Metal");

	/**
	 * The backlit glow panels.
	 */
	inline constexpr const TCHAR* BacklightMaterial = TEXT("M_Backlight");

	// The light and the effects (package E): the lasers' apertures; the beams, haze, jets and pyro are the engine's
	// lights, fog and Niagara systems.

	/**
	 * The laser apertures.
	 */
	inline constexpr const TCHAR* LaserSourceMaterial = TEXT("M_LaserSource");

	/**
	 * The materials whose content is laid out on a face: the screens and emitters, which read a mesh's first texture
	 * coordinates from 0 to 1 across each face, u across and v down. Every other material reads them in metres along
	 * the surface (one unit a metre, u along the piece's long axis), so it tiles by physical size; the second texture
	 * coordinates run from 0 to 1 over each piece of a mesh (over each face of a block), for wear that follows a piece.
	 */
	inline constexpr const TCHAR* FaceLayoutMaterials[] = {BacklightMaterial, CanopyMaterial, EdgeLightMaterial, LaserSourceMaterial, LedMaterial, SpineLedMaterial, StripMaterial};

	/**
	 * The finishes laid out on a face as `FaceLayoutMaterials` are: the small screens and the lens glass, whose iris is
	 * drawn across it.
	 */
	inline constexpr EFinish FaceLayoutFinishes[] = {EFinish::LensGlass, EFinish::MeterBars, EFinish::WaveformScreen};

	/**
	 * Whether a material or finish instance, named as this namespace names it, is laid out on a face
	 * (`FaceLayoutMaterials`, `FaceLayoutFinishes`) rather than measured in metres.
	 */
	PERIHELION_API bool IsLaidOutOnFace(FStringView Material);

	// The crowd and the performer (package F).

	/**
	 * The crowd.
	 */
	inline constexpr const TCHAR* PeopleMaterial = TEXT("M_People");

	/**
	 * The performer's skin.
	 */
	inline constexpr const TCHAR* SkinMaterial = TEXT("M_Skin");

	/**
	 * The performer's clothes.
	 */
	inline constexpr const TCHAR* FabricMaterial = TEXT("M_Fabric");

	/**
	 * The dancer variants of the crowd.
	 */
	inline constexpr int32 DancerVariantCount = 120;

	/**
	 * The mesh of one of the 120 dancer variants, `SM_Dancer_000` to `SM_Dancer_119`.
	 */
	PERIHELION_API FString DancerMesh(int32 Variant);

	/**
	 * The performer's body and clothes.
	 */
	inline constexpr const TCHAR* PerformerBodyMesh = TEXT("SM_PerformerBody");

	/**
	 * The performer's head, face and hair.
	 */
	inline constexpr const TCHAR* PerformerHeadMesh = TEXT("SM_PerformerHead");

	/**
	 * One of the performer's arms, posed by its two-bone chain.
	 */
	inline constexpr const TCHAR* PerformerArmMesh = TEXT("SM_PerformerArm");

	// The venue (package B1), merged per material and per moving part.

	/**
	 * A truss of a kind, whose bays follow its length: `SM_Truss_<length in centimetres>` for the standard section,
	 * `SM_TrussTower_<cm>` and `SM_TrussStand_<cm>` for the slimmer ones.
	 */
	PERIHELION_API FString TrussMesh(const VenueLayout::FTrussType& Type);

	/**
	 * The hall: floor, rake, back and side walls, balconies.
	 */
	inline constexpr const TCHAR* HallMesh = TEXT("SM_Hall");

	/**
	 * One roof girder with its flanges, the hall's length, instanced 11 times.
	 */
	inline constexpr const TCHAR* RoofGirderMesh = TEXT("SM_RoofGirder");

	/**
	 * One crossed pair of roof braces between two girders, instanced 120 times.
	 */
	inline constexpr const TCHAR* RoofBraceMesh = TEXT("SM_RoofBrace");

	/**
	 * One wall column with its corbel and base, instanced 17 times per side.
	 */
	inline constexpr const TCHAR* WallColumnMesh = TEXT("SM_WallColumn");

	/**
	 * The rigging hardware: carriers, picks, hang bars, hoist pins, plates.
	 */
	inline constexpr const TCHAR* SteelMesh = TEXT("SM_Steel");

	/**
	 * The platform and the booth's block.
	 */
	inline constexpr const TCHAR* PlatformMesh = TEXT("SM_Platform");

	/**
	 * One PA cabinet, instanced 60 times.
	 */
	inline constexpr const TCHAR* PaCabinetMesh = TEXT("SM_PaCabinet");

	/**
	 * The PA's hang bumpers, link rods and cables.
	 */
	inline constexpr const TCHAR* PaRiggingMesh = TEXT("SM_PaRigging");

	/**
	 * The display frames of the LED wall and the wings.
	 */
	inline constexpr const TCHAR* FramesMesh = TEXT("SM_Frames");

	/**
	 * One rail's LED strip frame and hoist pins, moved with its rail.
	 */
	inline constexpr const TCHAR* RailStripMesh = TEXT("SM_RailStrip");

	/**
	 * One flown batten's frames, plates and hoist pins, moved with its batten.
	 */
	inline constexpr const TCHAR* BattenMesh = TEXT("SM_Batten");

	/**
	 * A hoist cable of unit length, pointing up, scaled and aimed per frame.
	 */
	inline constexpr const TCHAR* CableMesh = TEXT("SM_Cable");

	/**
	 * One wing baffle, hanging from its top edge, lowered per frame.
	 */
	inline constexpr const TCHAR* BaffleMesh = TEXT("SM_Baffle");

	/**
	 * The hall's emissive faces (not Nanite): the LED wall, its wings, the booth's LED panel, the balcony strips, the
	 * roof spines and the washes' canopies.
	 */
	inline constexpr const TCHAR* ScreensMesh = TEXT("SM_Screens");

	/**
	 * One rail's LED strip (not Nanite), moved with its rail.
	 */
	inline constexpr const TCHAR* RailScreenMesh = TEXT("SM_RailScreen");

	/**
	 * One flown batten's two ribbon screens (not Nanite), moved with its batten.
	 */
	inline constexpr const TCHAR* BattenScreenMesh = TEXT("SM_BattenScreen");

	// The props (package B2).

	/**
	 * A moving head's base.
	 */
	inline constexpr const TCHAR* FixtureBaseMesh = TEXT("SM_FixtureBase");

	/**
	 * A moving head's yoke, turned by pan.
	 */
	inline constexpr const TCHAR* FixtureForkMesh = TEXT("SM_FixtureFork");

	/**
	 * A moving head's body, turned by tilt.
	 */
	inline constexpr const TCHAR* FixtureBodyMesh = TEXT("SM_FixtureBody");

	/**
	 * A hanging moving head's clamp.
	 */
	inline constexpr const TCHAR* FixtureClampMesh = TEXT("SM_FixtureClamp");

	/**
	 * The steel pad under a standing fixture, instanced under every one.
	 */
	inline constexpr const TCHAR* FixtureBasePadMesh = TEXT("SM_FixtureBasePad");

	/**
	 * The ladders' and the lasers' steel.
	 */
	inline constexpr const TCHAR* PropsRiggingMesh = TEXT("SM_PropsRigging");

	/**
	 * A laser projector with its mount.
	 */
	inline constexpr const TCHAR* LaserProjectorMesh = TEXT("SM_LaserProjector");

	/**
	 * A CO2 nozzle.
	 */
	inline constexpr const TCHAR* Co2NozzleMesh = TEXT("SM_Co2Nozzle");

	/**
	 * A pyro jet.
	 */
	inline constexpr const TCHAR* PyroJetMesh = TEXT("SM_PyroJet");

	/**
	 * The front of the stage: fascia, looms, stairs, risers, deck edges.
	 */
	inline constexpr const TCHAR* FrontOfStageMesh = TEXT("SM_FrontOfStage");

	/**
	 * A pit unit, instanced 40 times.
	 */
	inline constexpr const TCHAR* PitUnitMesh = TEXT("SM_PitUnit");

	/**
	 * A barricade section, instanced 54 times.
	 */
	inline constexpr const TCHAR* BarricadeMesh = TEXT("SM_Barricade");

	/**
	 * An apron slot's cable leads and junction box, instanced at every slot.
	 */
	inline constexpr const TCHAR* ApronLeadMesh = TEXT("SM_ApronLead");

	/**
	 * The black strips under the risers' edge lights.
	 */
	inline constexpr const TCHAR* RiserTrimMesh = TEXT("SM_RiserTrim");

	/**
	 * The risers' edge lights (not Nanite).
	 */
	inline constexpr const TCHAR* RiserEdgeLightsMesh = TEXT("SM_RiserEdgeLights");

	/**
	 * The booth set: console, mixers, accessories and leads.
	 */
	inline constexpr const TCHAR* BoothMesh = TEXT("SM_Booth");

	/**
	 * A player on the booth's desk, instanced four times.
	 */
	inline constexpr const TCHAR* BoothPlayerMesh = TEXT("SM_BoothPlayer");

	/**
	 * The red rails of an outer player.
	 */
	inline constexpr const TCHAR* BoothPlayerRailsMesh = TEXT("SM_BoothPlayerRails");

	/**
	 * A near-field cabinet, instanced six times.
	 */
	inline constexpr const TCHAR* MonitorCabinetMesh = TEXT("SM_MonitorCabinet");

	/**
	 * The booth's box and the desk's top.
	 */
	inline constexpr const TCHAR* BoothBlocksMesh = TEXT("SM_BoothBlocks");

	/**
	 * The cloth skirt under the desk.
	 */
	inline constexpr const TCHAR* BoothSkirtMesh = TEXT("SM_BoothSkirt");

	/**
	 * The solo view's set: the bar's steel.
	 */
	inline constexpr const TCHAR* SoloSetMesh = TEXT("SM_SoloSet");

	/**
	 * The solo set's deck (not Nanite).
	 */
	inline constexpr const TCHAR* SoloDeckMesh = TEXT("SM_SoloDeck");

	/**
	 * The screens and emitters: meshes Nanite does not render, whose components light the stage as emissive light
	 * sources.
	 */
	inline constexpr const TCHAR* EmissiveLightSourceMeshes[] = {ScreensMesh, RailScreenMesh, BattenScreenMesh, RiserEdgeLightsMesh};

	/**
	 * Whether a mesh is one of `EmissiveLightSourceMeshes`.
	 */
	PERIHELION_API bool IsEmissiveLightSource(FStringView Mesh);
}

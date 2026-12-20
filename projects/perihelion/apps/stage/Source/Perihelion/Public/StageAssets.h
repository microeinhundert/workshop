#pragma once

#include "CoreMinimal.h"

#include "Finish.h"

/**
 * The names and paths of everything the Generator writes, shared by the editor's steps that write an asset and the runtime parts that load it, so the two cannot drift apart. An asset lives at
 * `/Game/Generated/<Kind>/<Name>` (its package) with an object of the same name inside; the map at `/Game/Maps/Stage`. The names follow Unreal's prefixes: `SM_` a static mesh, `M_` a material,
 * `MI_` a material instance, `MPC_` a parameter collection, `T_` and `VT_` a texture and a volume texture.
 */
namespace Perihelion::StageAssets
{
	/** The stage map's package. */
	inline constexpr const TCHAR* MapPath = TEXT("/Game/Maps/Stage");

	/** The package of a generated static mesh, `/Game/Generated/Meshes/<Name>`. */
	PERIHELION_API FString MeshPath(FStringView Name);

	/** The package of a generated material, material instance or parameter collection, `/Game/Generated/Materials/<Name>`. */
	PERIHELION_API FString MaterialPath(FStringView Name);

	/** The package of a generated texture, `/Game/Generated/Textures/<Name>`. */
	PERIHELION_API FString TexturePath(FStringView Name);

	/** The object path of the asset in a package, `<Package>.<Name>`, which `LoadObject` and soft references take. */
	PERIHELION_API FString ObjectPath(FStringView PackagePath);

	/** The show's parameter collection (package A): the global show state every material reads. */
	inline constexpr const TCHAR* ShowCollection = TEXT("MPC_Show");

	// The surface materials (package C).

	/** The finish material (`finishMat`), parent of one instance per finish. */
	inline constexpr const TCHAR* FinishMaterialParent = TEXT("M_Finish");

	/** The instance of the finish material for one finish, `MI_Finish_<Finish>`. */
	PERIHELION_API FString FinishMaterial(EFinish Finish);

	/** The black rigging lit by the beams (`rigMat`). */
	inline constexpr const TCHAR* RigMaterial = TEXT("M_Rig");

	/** The plain near-black (`black`). */
	inline constexpr const TCHAR* BlackMaterial = TEXT("M_Black");

	/** The plain dark blue-black (`dark`). */
	inline constexpr const TCHAR* DarkMaterial = TEXT("M_Dark");

	/** The LED wall and its wings (`led`). */
	inline constexpr const TCHAR* LedMaterial = TEXT("M_Led");

	/** The flown battens' ribbon screens (`ribbon`). */
	inline constexpr const TCHAR* RibbonMaterial = TEXT("M_Ribbon");

	/** The risers' edge lights (`edgeLight`). */
	inline constexpr const TCHAR* EdgeLightMaterial = TEXT("M_EdgeLight");

	/** The balconies' strips (`strip`). */
	inline constexpr const TCHAR* StripMaterial = TEXT("M_Strip");

	/** The roof's spine LEDs (`spineLED`). */
	inline constexpr const TCHAR* SpineLedMaterial = TEXT("M_SpineLed");

	/** The roof's underside (the ceiling plane). */
	inline constexpr const TCHAR* CeilingMaterial = TEXT("M_Ceiling");

	/** The washes' canopies (`canopy`). */
	inline constexpr const TCHAR* CanopyMaterial = TEXT("M_Canopy");

	/** The washes' curtains (`washCurtain`). */
	inline constexpr const TCHAR* WashCurtainMaterial = TEXT("M_WashCurtain");

	/** The wing baffles (`baffle`). */
	inline constexpr const TCHAR* BaffleMaterial = TEXT("M_Baffle");

	/** The stage deck (`deck`). */
	inline constexpr const TCHAR* DeckMaterial = TEXT("M_Deck");

	/** The deck's rubber edges (`rubber`). */
	inline constexpr const TCHAR* RubberMaterial = TEXT("M_Rubber");

	/** The hall's floor (`floorFinish`). */
	inline constexpr const TCHAR* FloorMaterial = TEXT("M_Floor");

	/** The hall's side walls (`wallMat`). */
	inline constexpr const TCHAR* WallMaterial = TEXT("M_Wall");

	/** The booth's desk top (`worktop`). */
	inline constexpr const TCHAR* WorktopMaterial = TEXT("M_Worktop");

	/** The solo set's metal (`metal`). */
	inline constexpr const TCHAR* MetalMaterial = TEXT("M_Metal");

	// The light, the air and the grade (package E).

	/** The beam cones (`volumeMaterial`). */
	inline constexpr const TCHAR* BeamMaterial = TEXT("M_Beam");

	/** The laser rays (`laserMat`). */
	inline constexpr const TCHAR* LaserMaterial = TEXT("M_Laser");

	/** The laser apertures (`source`). */
	inline constexpr const TCHAR* LaserSourceMaterial = TEXT("M_LaserSource");

	/** The fixture flares (`flare`). */
	inline constexpr const TCHAR* FlareMaterial = TEXT("M_Flare");

	/** The dust motes. */
	inline constexpr const TCHAR* DustMaterial = TEXT("M_Dust");

	/** The pyro's fireballs. */
	inline constexpr const TCHAR* PyroMaterial = TEXT("M_Pyro");

	/** The pyro's sparks. */
	inline constexpr const TCHAR* SparkMaterial = TEXT("M_Spark");

	/** The CO2 jets' vapor (`steam`). */
	inline constexpr const TCHAR* SteamMaterial = TEXT("M_Steam");

	/** The additive haze panels (`haze`). */
	inline constexpr const TCHAR* HazeMaterial = TEXT("M_Haze");

	/** The glow panels (`backlight`). */
	inline constexpr const TCHAR* BacklightMaterial = TEXT("M_Backlight");

	/** The post-process pass of the original's tone: the peak-based contrast before bloom. */
	inline constexpr const TCHAR* GradeMaterial = TEXT("M_Grade");

	/** The CO2 jets' 64^3 vapor texture, from the original's random sequence. */
	inline constexpr const TCHAR* VaporTexture = TEXT("VT_Vapor");

	// The crowd and the performer (package F).

	/** The crowd (`people`). */
	inline constexpr const TCHAR* PeopleMaterial = TEXT("M_People");

	/** The performer's skin (`skin`). */
	inline constexpr const TCHAR* SkinMaterial = TEXT("M_Skin");

	/** The performer's clothes (`fabric`). */
	inline constexpr const TCHAR* FabricMaterial = TEXT("M_Fabric");

	/** The dancer variants of the crowd. */
	inline constexpr int32 DancerVariantCount = 120;

	/** The mesh of one of the 120 dancer variants, `SM_Dancer_000` to `SM_Dancer_119`. */
	PERIHELION_API FString DancerMesh(int32 Variant);

	/** The performer's body and clothes. */
	inline constexpr const TCHAR* PerformerBodyMesh = TEXT("SM_PerformerBody");

	/** The performer's head, face and hair (`headRig`). */
	inline constexpr const TCHAR* PerformerHeadMesh = TEXT("SM_PerformerHead");

	/** One of the performer's arms, posed by its two-bone chain. */
	inline constexpr const TCHAR* PerformerArmMesh = TEXT("SM_PerformerArm");

	// The venue (package B), merged per material and per moving part.

	/** A truss of the original's lattice (`truss`), whose bays follow its width: `SM_Truss_<width in centimetres>`. */
	PERIHELION_API FString TrussMesh(double WidthMetres);

	/** The hall: floor, rake, back and side walls, balconies. */
	inline constexpr const TCHAR* HallMesh = TEXT("SM_Hall");

	/** The roof: girders, diagonals and wall columns. */
	inline constexpr const TCHAR* RoofMesh = TEXT("SM_Roof");

	/** The merged rigging hardware (`steel`): carriers, picks, hang bars, hoist pins, plates. */
	inline constexpr const TCHAR* SteelMesh = TEXT("SM_Steel");

	/** The platform and the deck. */
	inline constexpr const TCHAR* PlatformMesh = TEXT("SM_Platform");

	/** The front of the stage: fascia, pit units, barricades, looms, stairs, risers, deck edges. */
	inline constexpr const TCHAR* FrontOfStageMesh = TEXT("SM_FrontOfStage");

	/** The booth set: players, console, desk, monitors, skirt and accessories. */
	inline constexpr const TCHAR* BoothMesh = TEXT("SM_Booth");

	/** One PA cabinet, instanced 60 times. */
	inline constexpr const TCHAR* PaCabinetMesh = TEXT("SM_PaCabinet");

	/** The PA's hang bumpers, link rods and cables. */
	inline constexpr const TCHAR* PaRiggingMesh = TEXT("SM_PaRigging");

	/** The display frames (`displayFrame`) of the LED wall and the wings. */
	inline constexpr const TCHAR* FramesMesh = TEXT("SM_Frames");

	/** One rail's LED strip and frame, moved with its rail. */
	inline constexpr const TCHAR* RailStripMesh = TEXT("SM_RailStrip");

	/** One flown batten's frames, plates and hoist pins, moved with its batten. */
	inline constexpr const TCHAR* BattenMesh = TEXT("SM_Batten");

	/** A hoist cable of unit length along +y, scaled and aimed per frame. */
	inline constexpr const TCHAR* CableMesh = TEXT("SM_Cable");

	/** The washes' trusses, canopies and curtains. */
	inline constexpr const TCHAR* WashesMesh = TEXT("SM_Washes");

	/** The wing baffles. */
	inline constexpr const TCHAR* BafflesMesh = TEXT("SM_Baffles");

	/** A plane of unit size in the original's XY, facing +z (`panel`), scaled per screen. */
	inline constexpr const TCHAR* PanelMesh = TEXT("SM_Panel");

	/** A fixture's base (`precisionUnit`'s first part). */
	inline constexpr const TCHAR* FixtureBaseMesh = TEXT("SM_FixtureBase");

	/** A fixture's fork, turned by pan. */
	inline constexpr const TCHAR* FixtureForkMesh = TEXT("SM_FixtureFork");

	/** A fixture's body, turned by tilt. */
	inline constexpr const TCHAR* FixtureBodyMesh = TEXT("SM_FixtureBody");

	/** A fixture's clamp (`bracket`). */
	inline constexpr const TCHAR* FixtureClampMesh = TEXT("SM_FixtureClamp");

	/** A laser projector with its mount. */
	inline constexpr const TCHAR* LaserProjectorMesh = TEXT("SM_LaserProjector");

	/** A CO2 nozzle. */
	inline constexpr const TCHAR* Co2NozzleMesh = TEXT("SM_Co2Nozzle");

	/** A pyro jet. */
	inline constexpr const TCHAR* PyroJetMesh = TEXT("SM_PyroJet");

	/** The solo view's set: its deck, bar truss and hero unit. */
	inline constexpr const TCHAR* SoloSetMesh = TEXT("SM_SoloSet");

	// The light's own geometry (package E).

	/** A beam cone of unit length and width, scaled per fixture. */
	inline constexpr const TCHAR* BeamConeMesh = TEXT("SM_BeamCone");

	/** A laser ray's quad of unit reach. */
	inline constexpr const TCHAR* LaserRayMesh = TEXT("SM_LaserRay");

	/** A flare's camera-facing quad. */
	inline constexpr const TCHAR* FlareMesh = TEXT("SM_Flare");

	/** A pyro fire box (3.5 by 8 by 3.5 m, its base at the origin). */
	inline constexpr const TCHAR* FireBoxMesh = TEXT("SM_FireBox");

	/** A pyro spark. */
	inline constexpr const TCHAR* SparkMesh = TEXT("SM_Spark");

	/** A CO2 vapor volume (6.7 by 12 by 5.6 m). */
	inline constexpr const TCHAR* SteamBoxMesh = TEXT("SM_SteamBox");

	/** The dust motes' cloud. */
	inline constexpr const TCHAR* DustMesh = TEXT("SM_Dust");
}

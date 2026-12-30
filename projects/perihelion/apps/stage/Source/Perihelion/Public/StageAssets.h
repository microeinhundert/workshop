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
 * texture and a volume texture, `FF_` a typeface, `S_` a sound.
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
	 * The package of a generated material, material instance or
	 * parameter collection, `/Game/Generated/Materials/<Name>`.
	 */
	PERIHELION_API FString MaterialPath(FStringView Name);

	/**
	 * The package of a generated texture, `/Game/Generated/Textures/<Name>`.
	 */
	PERIHELION_API FString TexturePath(FStringView Name);

	/**
	 * The package of a typeface brought in from its file, `/Game/Generated/Typefaces/<Name>`.
	 */
	PERIHELION_API FString TypefacePath(FStringView Name);

	/**
	 * The package of a generated sound, `/Game/Generated/Sounds/<Name>`.
	 */
	PERIHELION_API FString SoundPath(FStringView Name);

	/**
	 * One beat of the heart that is heard as the opening begins.
	 */
	inline constexpr const TCHAR* HeartSound = TEXT("S_Heart");

	/**
	 * The bed of sound under the opening, from its start to the hit.
	 */
	inline constexpr const TCHAR* OpeningBedSound = TEXT("S_OpeningBed");

	/**
	 * The brass that answers the name once the announcement has been spoken.
	 */
	inline constexpr const TCHAR* OpeningAnswerSound = TEXT("S_OpeningAnswer");

	/**
	 * The hit the opening ends in, which is the show's first beat.
	 */
	inline constexpr const TCHAR* OpeningHitSound = TEXT("S_OpeningHit");

	/**
	 * The object path of the asset in a package, `<Package>.<Name>`, which `LoadObject` and soft references take.
	 */
	PERIHELION_API FString ObjectPath(FStringView PackagePath);

	/**
	 * The show's parameter collection: the global show state every material reads.
	 */
	inline constexpr const TCHAR* ShowCollection = TEXT("MPC_Show");

	/**
	 * How a strobe's bar spreads its light, as a light's profile (`StrobeField::BarFan`).
	 */
	inline constexpr const TCHAR* StrobeBarProfile = TEXT("T_StrobeBarFan");

	/**
	 * How its plates spread theirs (`StrobeField::PlateFan`).
	 */
	inline constexpr const TCHAR* StrobePlateProfile = TEXT("T_StrobePlateFan");

	/**
	 * The confetti: tissue that light shines through and film that mirrors it.
	 */
	inline constexpr const TCHAR* ConfettiMaterial = TEXT("M_Confetti");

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
	 * The face of a strobe of the field under the roof: its bar and its two plates.
	 */
	inline constexpr const TCHAR* StrobeFaceMaterial = TEXT("M_StrobeFace");

	/**
	 * The round diffuser of a pixel line's tubes under the roof.
	 */
	inline constexpr const TCHAR* PixelTubeFaceMaterial = TEXT("M_PixelTubeFace");

	/**
	 * The parameter of that material that takes the lines' pixels (`PixelLines::TexelsOf`).
	 */
	inline constexpr const TCHAR* PixelsParameter = TEXT("Pixels");

	/**
	 * The LED lines along the roof's spines.
	 */
	inline constexpr const TCHAR* SpineLedMaterial = TEXT("M_SpineLed");

	/**
	 * The underside of the roof's deck.
	 */
	inline constexpr const TCHAR* CeilingMaterial = TEXT("M_Ceiling");

	/**
	 * The washes' canopy strips.
	 */
	inline constexpr const TCHAR* CanopyMaterial = TEXT("M_Canopy");

	/**
	 * The exit signs' lit faces.
	 */
	inline constexpr const TCHAR* ExitSignMaterial = TEXT("M_ExitSign");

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
	 * The acoustic panels of the walls behind the balconies.
	 */
	inline constexpr const TCHAR* WallMaterial = TEXT("M_Wall");

	/**
	 * The roof's steel, satin dark grey paint.
	 */
	inline constexpr const TCHAR* RoofSteelMaterial = TEXT("M_RoofSteel");

	/**
	 * The hall's fair-faced concrete, cast in panels: the wall round the floor and the stair towers.
	 */
	inline constexpr const TCHAR* ConcreteMaterial = TEXT("M_Concrete");

	/**
	 * The stands' precast terraces.
	 */
	inline constexpr const TCHAR* TerraceMaterial = TEXT("M_Terrace");

	/**
	 * The hall's galvanised steel: rails, gratings, ducts and trays.
	 */
	inline constexpr const TCHAR* ZincMaterial = TEXT("M_Zinc");

	/**
	 * The outer walls' ribbed sheet, satin black.
	 */
	inline constexpr const TCHAR* LinerMaterial = TEXT("M_Liner");

	/**
	 * The seats' shells.
	 */
	inline constexpr const TCHAR* SeatMaterial = TEXT("M_Seat");

	/**
	 * The doors' paint.
	 */
	inline constexpr const TCHAR* DoorMaterial = TEXT("M_Door");

	/**
	 * The opal lenses of the stands' step lights, lit whatever the show does.
	 */
	inline constexpr const TCHAR* StepLensMaterial = TEXT("M_StepLens");

	/**
	 * The glass of the hall's lamps while they burn.
	 */
	inline constexpr const TCHAR* LampLensMaterial = TEXT("M_LampLens");

	/**
	 * The panes of the hall's shut doors, the corridor's light behind them.
	 */
	inline constexpr const TCHAR* DoorPaneMaterial = TEXT("M_DoorPane");

	/**
	 * The faces of the control room's screens.
	 */
	inline constexpr const TCHAR* ControlRoomScreenMaterial = TEXT("M_ControlRoomScreen");

	/**
	 * Clear glass one looks through: the control room's window.
	 */
	inline constexpr const TCHAR* ClearGlassMaterial = TEXT("M_ClearGlass");

	/**
	 * The booth's desk top.
	 */
	inline constexpr const TCHAR* WorktopMaterial = TEXT("M_Worktop");

	/**
	 * The backlit glow panels.
	 */
	inline constexpr const TCHAR* BacklightMaterial = TEXT("M_Backlight");

	/**
	 * The laser projectors' apertures.
	 */
	inline constexpr const TCHAR* LaserSourceMaterial = TEXT("M_LaserSource");

	/**
	 * The materials whose content is laid out on a face: the screens and emitters, which read a mesh's first texture
	 * coordinates from 0 to 1 across each face, u across and v down. Every other material reads them in metres along
	 * the surface (one unit a metre, u along the piece's long axis), so it tiles by physical size; the second texture
	 * coordinates run from 0 to 1 over each piece of a mesh (over each face of a block), for wear that follows a piece.
	 */
	inline constexpr const TCHAR* FaceLayoutMaterials[] = {BacklightMaterial, CanopyMaterial, EdgeLightMaterial, ExitSignMaterial, LaserSourceMaterial, LedMaterial, SpineLedMaterial, StripMaterial, StrobeFaceMaterial};

	/**
	 * The finishes laid out on a face as `FaceLayoutMaterials` are: the
	 * small screens and the lens glass, whose iris is drawn across it.
	 */
	inline constexpr EFinish FaceLayoutFinishes[] = {EFinish::DeskSheet, EFinish::LensGlass, EFinish::MeterBars, EFinish::WaveformScreen};

	/**
	 * Whether a material or finish instance, named as this namespace names it, is laid out on a face
	 * (`FaceLayoutMaterials`, `FaceLayoutFinishes`) rather than measured in metres.
	 */
	PERIHELION_API bool IsLaidOutOnFace(FStringView Material);

	/**
	 * The crowd's people.
	 */
	inline constexpr const TCHAR* PeopleMaterial = TEXT("M_People");

	/**
	 * The performer's skin.
	 */
	inline constexpr const TCHAR* SkinMaterial = TEXT("M_Skin");

	/**
	 * The black cloth of the skirt under the booth's desk.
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

	/**
	 * A truss of a kind, whose bays follow its length: `SM_Truss_<length in centimetres>` for the standard section,
	 * `SM_TrussTower_<cm>` and `SM_TrussStand_<cm>` for the slimmer ones.
	 */
	PERIHELION_API FString TrussMesh(const VenueLayout::FTrussType& Type);

	/**
	 * The ground the audience stands on: the floor, the rake and the wall at its back.
	 */
	inline constexpr const TCHAR* HallMesh = TEXT("SM_Hall");

	/**
	 * One of the roof's main trusses.
	 */
	inline constexpr const TCHAR* MainTrussMesh = TEXT("SM_MainTruss");

	/**
	 * One beam of the rigging grid.
	 */
	inline constexpr const TCHAR* RiggingBeamMesh = TEXT("SM_RiggingBeam");

	/**
	 * One crossed pair of braces between two main trusses, from the top chord of each to the other's bottom chord.
	 */
	inline constexpr const TCHAR* TrussBraceMesh = TEXT("SM_TrussBrace");

	/**
	 * One crossed pair of braces between two main trusses' top chords.
	 */
	inline constexpr const TCHAR* ChordBraceMesh = TEXT("SM_ChordBrace");

	/**
	 * One purlin under the roof's deck.
	 */
	inline constexpr const TCHAR* PurlinMesh = TEXT("SM_Purlin");

	/**
	 * A piece of the roof's deck between two purlins.
	 */
	inline constexpr const TCHAR* RoofDeckMesh = TEXT("SM_RoofDeck");

	/**
	 * A piece of the roof's deck with a smoke vent in it.
	 */
	inline constexpr const TCHAR* RoofVentMesh = TEXT("SM_RoofVent");

	/**
	 * One column under a main truss's end.
	 */
	inline constexpr const TCHAR* HallColumnMesh = TEXT("SM_HallColumn");

	/**
	 * One post of the upstage or the back wall.
	 */
	inline constexpr const TCHAR* GablePostMesh = TEXT("SM_GablePost");

	/**
	 * One of the hall's four outer walls with its rails.
	 */
	inline constexpr const TCHAR* OuterWallMesh = TEXT("SM_OuterWall");

	/**
	 * A piece of the roof's catwalks.
	 */
	inline constexpr const TCHAR* CatwalkMesh = TEXT("SM_Catwalk");

	/**
	 * A piece of catwalk whose rails stop short of its far end on both sides, where another way crosses.
	 */
	inline constexpr const TCHAR* CatwalkCrossingMesh = TEXT("SM_CatwalkCrossing");

	/**
	 * A piece of catwalk whose rail stops short of its far end on one
	 * side, where a way turns off: toward z for +1, against it for -1.
	 */
	PERIHELION_API FString CatwalkTurnMesh(int32 Side);

	/**
	 * The rail across the end of a catwalk.
	 */
	inline constexpr const TCHAR* CatwalkEndMesh = TEXT("SM_CatwalkEnd");

	/**
	 * The control room over the last back balcony.
	 */
	inline constexpr const TCHAR* ControlRoomMesh = TEXT("SM_ControlRoom");

	/**
	 * The control room's window (not Nanite).
	 */
	inline constexpr const TCHAR* ControlRoomGlassMesh = TEXT("SM_ControlRoomGlass");

	/**
	 * One of the hall's house lights.
	 */
	inline constexpr const TCHAR* HouseLightMesh = TEXT("SM_HouseLight");

	/**
	 * A batten of light under a balcony.
	 */
	inline constexpr const TCHAR* BalconyLightMesh = TEXT("SM_BalconyLight");

	/**
	 * The lit glass of a house light (not Nanite).
	 */
	inline constexpr const TCHAR* HouseLightLensMesh = TEXT("SM_HouseLightLens");

	/**
	 * The lit cover of a batten under a balcony (not Nanite).
	 */
	inline constexpr const TCHAR* BalconyLightLensMesh = TEXT("SM_BalconyLightLens");

	/**
	 * A length of the roof's ducts, bare zinc or painted black.
	 */
	PERIHELION_API FString DuctMesh(bool bIsBlack);

	/**
	 * A nozzle on such a duct.
	 */
	PERIHELION_API FString DuctNozzleMesh(bool bIsBlack);

	/**
	 * A sprinkler branch under a purlin, with its heads.
	 */
	inline constexpr const TCHAR* SprinklerBranchMesh = TEXT("SM_SprinklerBranch");

	/**
	 * A clamp on a beam's flange, its eye under it.
	 */
	inline constexpr const TCHAR* BeamClampMesh = TEXT("SM_BeamClamp");

	/**
	 * A sling's basket round a truss's chord, with its shackle.
	 */
	inline constexpr const TCHAR* ChordBasketMesh = TEXT("SM_ChordBasket");

	/**
	 * A piece of a drape's track.
	 */
	inline constexpr const TCHAR* DrapeTrackMesh = TEXT("SM_DrapeTrack");

	/**
	 * One panel of drape, `SM_Drape_0` to `SM_Drape_2`, each falling its own way.
	 */
	PERIHELION_API FString DrapeMesh(int32 Variant);

	/**
	 * The step lights of one bay of a balcony (not Nanite).
	 */
	inline constexpr const TCHAR* BalconyStepLightsMesh = TEXT("SM_BalconyStepLights");

	/**
	 * The step lights of one bay of the upper tier (not Nanite).
	 */
	inline constexpr const TCHAR* TierStepLightsMesh = TEXT("SM_TierStepLights");

	/**
	 * One bay of a balcony.
	 */
	inline constexpr const TCHAR* BalconyBayMesh = TEXT("SM_BalconyBay");

	/**
	 * One bay of the first back balcony over an exit from the floor.
	 */
	inline constexpr const TCHAR* PortalBayMesh = TEXT("SM_PortalBay");

	/**
	 * The wall behind one bay of a balcony under another.
	 */
	inline constexpr const TCHAR* BalconyWallMesh = TEXT("SM_BalconyWall");

	/**
	 * The wall behind one bay of a side's or the back's highest balcony.
	 */
	inline constexpr const TCHAR* BalconyTallWallMesh = TEXT("SM_BalconyTallWall");

	/**
	 * One bay of the upper tier.
	 */
	inline constexpr const TCHAR* UpperTierBayMesh = TEXT("SM_UpperTierBay");

	/**
	 * One bay of the upper tier with a vomitory in it.
	 */
	inline constexpr const TCHAR* VomitoryBayMesh = TEXT("SM_VomitoryBay");

	/**
	 * One bay of the wall beside the audience floor.
	 */
	inline constexpr const TCHAR* FloorWallBayMesh = TEXT("SM_FloorWallBay");

	/**
	 * One bay of the wall beside the audience floor with an exit in it.
	 */
	inline constexpr const TCHAR* FloorExitBayMesh = TEXT("SM_FloorExitBay");

	/**
	 * The same where the rake has begun to rise, its exit raised with it.
	 */
	inline constexpr const TCHAR* RaisedExitBayMesh = TEXT("SM_RaisedExitBay");

	/**
	 * The stair tower at the stage's end of a side's stands, side -1 (house left) or +1 (house right).
	 */
	PERIHELION_API FString StairTowerMesh(int32 Side);

	/**
	 * The stair core in the corner between a side's and the back's stands.
	 */
	inline constexpr const TCHAR* CornerCoreMesh = TEXT("SM_CornerCore");

	/**
	 * A row of thirteen seats.
	 */
	inline constexpr const TCHAR* SeatRowMesh = TEXT("SM_SeatRow");

	/**
	 * A row of four seats beside an opening.
	 */
	inline constexpr const TCHAR* ShortSeatRowMesh = TEXT("SM_ShortSeatRow");

	/**
	 * An exit's pair of doors with their frame.
	 */
	inline constexpr const TCHAR* ExitDoorMesh = TEXT("SM_ExitDoor");

	/**
	 * The doors at the end of a portal with their frame.
	 */
	inline constexpr const TCHAR* PortalDoorMesh = TEXT("SM_PortalDoor");

	/**
	 * The door behind a balcony with its frame.
	 */
	inline constexpr const TCHAR* BalconyDoorMesh = TEXT("SM_BalconyDoor");

	/**
	 * The piece of concourse behind an open door of a balcony, with the door's frame and its leaf.
	 */
	inline constexpr const TCHAR* ConcourseMesh = TEXT("SM_Concourse");

	/**
	 * The lit panel in that piece's ceiling (not Nanite).
	 */
	inline constexpr const TCHAR* ConcoursePanelMesh = TEXT("SM_ConcoursePanel");

	/**
	 * The wall behind the first balcony with an open doorway in it.
	 */
	inline constexpr const TCHAR* DoorwayWallMesh = TEXT("SM_DoorwayWall");

	/**
	 * The wall behind the second balcony, up to the tier's rows, with an open doorway in it.
	 */
	inline constexpr const TCHAR* TallDoorwayWallMesh = TEXT("SM_TallDoorwayWall");

	/**
	 * An exit sign's housing behind its lit face.
	 */
	inline constexpr const TCHAR* ExitSignHousingMesh = TEXT("SM_ExitSignHousing");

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
	 * The hall's emissive faces (not Nanite): the LED wall, its wings, the booth's
	 * LED panel, the balcony strips, the roof spines and the washes' canopies.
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
	 * A vertical fogger, which throws a column of smoke.
	 */
	inline constexpr const TCHAR* VerticalFoggerMesh = TEXT("SM_VerticalFogger");

	/**
	 * A fan-driven smoke generator in its touring case.
	 */
	inline constexpr const TCHAR* FanGeneratorMesh = TEXT("SM_FanGenerator");

	/**
	 * A plain fog machine in its bracket.
	 */
	inline constexpr const TCHAR* FogMachineMesh = TEXT("SM_FogMachine");

	/**
	 * A twin-barrelled confetti cannon under a roof truss, from its clamps down.
	 */
	inline constexpr const TCHAR* ConfettiCannonMesh = TEXT("SM_ConfettiCannon");

	/**
	 * A strobe of the field under the roof, from its clamps down, without its face.
	 */
	inline constexpr const TCHAR* StrobeMesh = TEXT("SM_Strobe");

	/**
	 * The face of a strobe, which its light leaves from.
	 */
	inline constexpr const TCHAR* StrobeFaceMesh = TEXT("SM_StrobeFace");

	/**
	 * A metre of a pixel line under the roof: a tube, the batten over it and the lead along that, without its diffuser.
	 */
	inline constexpr const TCHAR* PixelTubeMesh = TEXT("SM_PixelTube");

	/**
	 * The tube's diffuser, which its light leaves from.
	 */
	inline constexpr const TCHAR* PixelTubeFaceMesh = TEXT("SM_PixelTubeFace");

	/**
	 * The front of the stage: fascia, looms, stairs, risers, deck edges.
	 */
	inline constexpr const TCHAR* FrontOfStageMesh = TEXT("SM_FrontOfStage");

	/**
	 * A pit unit, instanced 40 times.
	 */
	inline constexpr const TCHAR* PitUnitMesh = TEXT("SM_PitUnit");

	/**
	 * The front-of-house position in the audience: its desks, its riser and its lamps.
	 */
	inline constexpr const TCHAR* FrontOfHouseMesh = TEXT("SM_FrontOfHouse");

	/**
	 * A barricade section, instanced 54 times before the pit and round the front-of-house position.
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
	 * The screens and emitters: meshes Nanite does not render,
	 * whose components light the stage as emissive light sources.
	 */
	inline constexpr const TCHAR* EmissiveLightSourceMeshes[] = {ScreensMesh, RailScreenMesh, BattenScreenMesh, RiserEdgeLightsMesh};

	/**
	 * Whether a mesh is one of `EmissiveLightSourceMeshes`.
	 */
	PERIHELION_API bool IsEmissiveLightSource(FStringView Mesh);
}

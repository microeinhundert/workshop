#pragma once

#include "CoreMinimal.h"

/**
 * The names of the props' meshes that `StageAssets` does not name yet, shared by the props' Generator step that writes them and the props' part that places them. Each would move into
 * `StageAssets` (package A's) at the merge.
 */
namespace Perihelion::PropsAssets
{
	/** The steel pad under a standing fixture, instanced under every one. */
	inline constexpr const TCHAR* BasePadMesh = TEXT("SM_FixtureBasePad");

	/** A pit unit, instanced 40 times. */
	inline constexpr const TCHAR* PitUnitMesh = TEXT("SM_PitUnit");

	/** A barricade section, instanced 54 times. */
	inline constexpr const TCHAR* BarricadeMesh = TEXT("SM_Barricade");

	/** An apron slot's cable leads and junction box, instanced at every slot. */
	inline constexpr const TCHAR* ApronLeadMesh = TEXT("SM_ApronLead");

	/** The black strips under the risers' edge lights. */
	inline constexpr const TCHAR* RiserTrimMesh = TEXT("SM_RiserTrim");

	/** The risers' edge lights. */
	inline constexpr const TCHAR* RiserEdgeLightsMesh = TEXT("SM_RiserEdgeLights");

	/** A player on the booth's desk, instanced four times. */
	inline constexpr const TCHAR* PlayerMesh = TEXT("SM_BoothPlayer");

	/** The red rails of an outer player. */
	inline constexpr const TCHAR* PlayerRailsMesh = TEXT("SM_BoothPlayerRails");

	/** A near-field cabinet, instanced six times. */
	inline constexpr const TCHAR* MonitorCabinetMesh = TEXT("SM_MonitorCabinet");

	/** The booth's box and the desk's top. */
	inline constexpr const TCHAR* BoothBlocksMesh = TEXT("SM_BoothBlocks");

	/** The cloth skirt under the desk. */
	inline constexpr const TCHAR* SkirtMesh = TEXT("SM_BoothSkirt");

	/** The ladders' and the lasers' steel. */
	inline constexpr const TCHAR* RiggingMesh = TEXT("SM_PropsRigging");

	/** The solo set's deck. */
	inline constexpr const TCHAR* SoloDeckMesh = TEXT("SM_SoloDeck");
}

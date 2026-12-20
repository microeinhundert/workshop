#pragma once

class UStaticMesh;

namespace Perihelion
{
	/** The generated meshes the stage map places, each already carrying its material. */
	struct FStageMapAssets
	{
		/** The hall's floor, a glossy slab whose top is the original's ground plane. */
		UStaticMesh& Floor;

		/** The LED wall, an emissive slab. */
		UStaticMesh& LedWall;

		/** A steel pillar, a round column standing on its base. */
		UStaticMesh& Pillar;

		/** A speaker cabinet, a bevelled box standing on its base. */
		UStaticMesh& Speaker;

		/** A box truss of thin steel tubes, spanning across the stage. */
		UStaticMesh& Truss;
	};
}

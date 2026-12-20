#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/** How a mesh asset is built: `MeshAssetWriter::Solid`, `Thin` or `NotNanite`. */
	struct FMeshAssetSettings
	{
		/** Whether Nanite renders the mesh: every opaque mesh of the stage. */
		bool bIsNanite = true;

		/**
		 * Whether the mesh's Nanite fallback and its ray tracing proxy keep every triangle: for lattices of members a few centimetres thin (truss tubes, rods, cables), which a reduced proxy drops
		 * from the ray-traced shadows the spot lights cast through them and from reflections (projects/perihelion/docs/research/unreal-5.9-on-apple-silicon.md#2-nanite-on-metal).
		 */
		bool bKeepsEveryTriangle = false;

		/** How far a material's world position offset may move the mesh's vertices, centimetres: the mesh's bounds grow by it on every side. */
		double MaxWorldPositionOffset = 0.0;
	};
}

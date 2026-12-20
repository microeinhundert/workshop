#pragma once

#include "CoreMinimal.h"

#include "Kernel/MeshAssetWriter.h"
#include "Venue/VenueModel.h"

/** Every mesh the venue step writes: its name, what kind of surface it is and how it is modelled. */
namespace Perihelion::VenueMeshes
{
	/** What a mesh's surface is, which decides how the engine builds it. */
	enum class ESurface : uint8
	{
		/** Opaque bodies: Nanite. */
		Solid,

		/** Opaque members thin enough for a reduced fallback to lose them (tubes, rods, slats): Nanite, its fallback and ray tracing proxy keeping every triangle. */
		Thin,

		/** Emissive faces: not Nanite, so their materials may be translucent or additive. */
		Emissive,
	};

	/** One of the venue's meshes. */
	struct FVenueMesh
	{
		/** The asset's name, as `StageAssets` or `VenueAssets` names it. */
		FString Name;

		ESurface Surface = ESurface::Solid;

		/** Models the mesh from the design sheet. */
		TFunction<FVenueModel()> Model;
	};

	/** The venue's meshes: one per kind of truss, then the rig, the PA, the hall and the screens. */
	TArray<FVenueMesh> All();

	/** How a surface's mesh is built. */
	FMeshAssetSettings Settings(ESurface Surface);
}

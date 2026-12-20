#pragma once

#include "CoreMinimal.h"

#include "Kernel/MeshAssetWriter.h"
#include "Props/PropsModel.h"

/** Every mesh of the props: what the Generator's `Props` step writes and the props' part places. */
namespace Perihelion::PropsMeshes
{
	/** One mesh: its name, the material each of its material ids is drawn with, how it is built and the model it is made from. */
	struct FPropsMesh
	{
		/** Its name, from `StageAssets` or `PropsAssets`. */
		FString Name;

		/** Its slots, indexed by the model's material ids. */
		TArray<FMeshSlot> Slots;

		/** Nanite, and whether its fallback keeps every triangle. */
		FMeshAssetSettings Settings;

		/** Models it. */
		TFunction<FPropsModel()> Model;
	};

	/** Every mesh of the props, in the order the step writes them. */
	TArray<FPropsMesh> Catalogue();
}

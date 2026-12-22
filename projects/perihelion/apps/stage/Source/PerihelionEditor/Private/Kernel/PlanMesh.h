#pragma once

#include "CoreMinimal.h"

#include "Kernel/MeshAssetSettings.h"
#include "Kernel/MeshSlot.h"
#include "Kernel/PlanModel.h"

namespace Perihelion
{
	/**
	 * One mesh of a catalogue the Generator writes: its name, the material each of its material ids is drawn with, how
	 * it is built and the model it is made from.
	 */
	struct FPlanMesh
	{
		/**
		 * Its name, as `StageAssets` names it.
		 */
		FString Name;

		/**
		 * Its slots, indexed by the model's material ids.
		 */
		TArray<FMeshSlot> Slots;

		/**
		 * How it is built: `MeshAssetWriter::Solid`, `Thin` or `NotNanite`.
		 */
		FMeshAssetSettings Settings;

		/**
		 * Models it.
		 */
		TFunction<FPlanModel()> Model;
	};
}

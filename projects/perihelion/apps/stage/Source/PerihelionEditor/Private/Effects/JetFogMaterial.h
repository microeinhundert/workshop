#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MaterialGraph.h"

class UMaterialParameterCollection;
class UTexture;

/**
 * The material of a CO2 jet's fog (`JetFog::Material`): a box around the jet through which each view ray is marched,
 * the plume read from `MPC_Plumes`, torn by its flow's eddies and lit by the heads whose beams cross it
 * (`Shaders/StageJet.ush`).
 */
namespace Perihelion::JetFogMaterial
{
	/**
	 * How the material blends: over the scene, its own light added to what it lets through.
	 */
	FMaterialSettings Settings();

	/**
	 * Builds the material's graph from the collection of the plumes and the texture the LED wall's picture is made
	 * with.
	 */
	TValueOrError<void, FString> Build(FMaterialGraph& Graph, UMaterialParameterCollection& Plumes, UTexture& Turbulence);
}

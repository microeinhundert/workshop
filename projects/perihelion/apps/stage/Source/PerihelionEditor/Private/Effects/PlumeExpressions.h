#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "Kernel/MaterialGraph.h"

class UMaterialParameterCollection;

/**
 * Wires the plumes that stand in the air (`PlumeBlock`, `MPC_Plumes`) into a material's custom expression, so its HLSL
 * reads them as the struct `Plumes` of `Shaders/StagePlumes.ush`:
 *
 *     UMaterialParameterCollection* const Plumes = Context.Find<UMaterialParameterCollection>(StageAssets::MaterialPath(PlumeBlock::Collection));
 *     const PlumeExpressions::FReader Reader = PlumeExpressions::Read(Graph, *Plumes);
 *     Inputs.Append(Reader.Inputs);
 *     Graph.Custom(TEXT("Shaft"), CMOT_Float3, Reader.Prologue + Body, Inputs, {TEXT("StagePlumes.ush"), TEXT("StageBeam.ush")});
 *
 * The step that writes the material names `EffectMaterials`, which writes the collection, among the steps it needs.
 */
namespace Perihelion::PlumeExpressions
{
	/**
	 * What a custom expression needs to read the plumes.
	 */
	struct FReader
	{
		/**
		 * The expression's inputs: the collection's count and every plume's vectors.
		 */
		TArray<TPair<FName, FGraphValue>> Inputs;

		/**
		 * The HLSL that gathers the inputs into `const FStagePlumes Plumes`, to stand before the expression's own.
		 */
		FString Prologue;
	};

	/**
	 * Reads the plumes' collection, as the Generator wrote it, into a graph.
	 */
	FReader Read(FMaterialGraph& Graph, UMaterialParameterCollection& Collection);
}

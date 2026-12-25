#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Surfaces/MaterialSets.h"

/**
 * The stage's materials: the equipment's finishes, the stage's and the hall's surfaces and the light sources drawn as
 * screens, written and then compiled together for the stage's shader platform, every static switch's permutation
 * included, so a material that does not compile fails the run.
 */
PERIHELION_GENERATOR_STEP(Materials, Perihelion::StepOrder::Materials, ShowCollection, ScreenAtlas, Textures)
{
	using namespace Perihelion;

	FWrittenMaterials Written;

	for (const auto Write : {&FinishMaterials::Write, &SurfaceMaterials::Write, &ScreenMaterials::Write})
	{
		TValueOrError<void, FString> Wrote = Write(Context, Written);

		if (Wrote.HasError())
		{
			return MakeError(Wrote.StealError());
		}
	}

	return MaterialAssetWriter::Compile(Written);
}

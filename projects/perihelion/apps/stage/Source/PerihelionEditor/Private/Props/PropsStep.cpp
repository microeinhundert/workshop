#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorStep.h"
#include "Props/PropsMeshes.h"

/**
 * Writes the props' meshes, each drawn with the materials the run wrote before it.
 */
PERIHELION_GENERATOR_STEP(Props, Perihelion::StepOrder::Meshes, Materials)
{
	return Perihelion::DynamicMeshAssetWriter::WriteCatalogue(Context, TEXT("Props"), Perihelion::PropsMeshes::Catalogue());
}

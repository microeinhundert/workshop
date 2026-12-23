#include "Hall/HallMeshes.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorStep.h"

/**
 * Writes the hall's meshes, each drawn with the materials the run wrote before it.
 */
PERIHELION_GENERATOR_STEP(Hall, Perihelion::StepOrder::Meshes, Materials)
{
	return Perihelion::DynamicMeshAssetWriter::WriteCatalogue(Context, TEXT("Hall"), Perihelion::HallMeshes::Catalogue());
}

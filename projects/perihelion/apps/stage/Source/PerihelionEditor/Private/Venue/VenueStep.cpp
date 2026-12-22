#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorStep.h"
#include "Venue/VenueMeshes.h"

/**
 * Writes the venue's meshes, each drawn with the materials the run wrote before it.
 */
PERIHELION_GENERATOR_STEP(Venue, Perihelion::StepOrder::Meshes, Materials)
{
	return Perihelion::DynamicMeshAssetWriter::WriteCatalogue(Context, TEXT("Venue"), Perihelion::VenueMeshes::Catalogue());
}

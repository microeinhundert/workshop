#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorStep.h"
#include "Venue/VenueMeshes.h"

PERIHELION_GENERATOR_STEP(Venue, Perihelion::StepOrder::Meshes, Materials)
{
	return Perihelion::DynamicMeshAssetWriter::WriteCatalogue(Context, TEXT("Venue"), Perihelion::VenueMeshes::Catalogue());
}

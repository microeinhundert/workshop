#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorStep.h"
#include "Props/PropsMeshes.h"

PERIHELION_GENERATOR_STEP(Props, Perihelion::StepOrder::Meshes, Materials)
{
	return Perihelion::DynamicMeshAssetWriter::WriteCatalogue(Context, TEXT("Props"), Perihelion::PropsMeshes::Catalogue());
}

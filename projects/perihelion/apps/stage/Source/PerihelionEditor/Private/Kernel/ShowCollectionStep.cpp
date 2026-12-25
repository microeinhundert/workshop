#include "Kernel/CollectionWriter.h"
#include "Kernel/GeneratorStep.h"
#include "ShowParameters.h"
#include "StageAssets.h"

/**
 * The show's parameter collection, `MPC_Show`: one field per `ShowParameters` field, which the stage actor writes every
 * frame.
 */
PERIHELION_GENERATOR_STEP(ShowCollection, Perihelion::StepOrder::ShowCollection)
{
	using namespace Perihelion;

	TArray<CollectionWriter::FScalarField> Scalars;

	for (const ShowParameters::FScalarField& Field : ShowParameters::Scalars)
	{
		Scalars.Add({.Name = Field.Name, .Default = Field.Default});
	}

	TArray<FName> Vectors;

	for (const TCHAR* const Field : ShowParameters::Vectors)
	{
		Vectors.Add(Field);
	}

	CollectionWriter::Write(Context, StageAssets::ShowCollection, Scalars, Vectors);

	return MakeValue();
}

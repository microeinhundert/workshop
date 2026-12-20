#pragma once

#include "Commandlets/Commandlet.h"

#include "PerihelionGenerateCommandlet.generated.h"

/**
 * The Generator: builds the stage's meshes, materials, textures and map from code, headless and reproducibly, so everything under `Content/` is a build product. The engine runs it for
 * `-run=PerihelionGenerate`; it runs every step registered with `PERIHELION_GENERATOR_STEP` in their order, or with `-Only=<Step>[,<Step>…]` only those, saving after each, and the process
 * exits with what `Main` returns: 0 once everything it writes is saved, 1 at the first failure.
 */
UCLASS()
class UPerihelionGenerateCommandlet : public UCommandlet
{
	GENERATED_BODY()

public:
	UPerihelionGenerateCommandlet();

	virtual int32 Main(const FString& Params) override;
};

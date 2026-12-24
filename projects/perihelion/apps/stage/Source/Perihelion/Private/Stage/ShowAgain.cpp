#include "Stage/ShowAgain.h"

#include "Engine/World.h"
#include "UObject/UObjectIterator.h"

#include "PerihelionStage.h"

FConsoleVariableDelegate Perihelion::ShowsAgain()
{
	return FConsoleVariableDelegate::CreateLambda([](IConsoleVariable* /*Variable*/) {
		for (TObjectIterator<APerihelionStage> Stage; Stage; ++Stage)
		{
			if (Stage->GetWorld() && Stage->GetWorld()->IsGameWorld())
			{
				Stage->ShowAgain();
			}
		}
	});
}

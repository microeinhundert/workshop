#pragma once

#include "CoreMinimal.h"
#include "UObject/Object.h"

#include "KeptSettings.generated.h"

/**
 * What a viewer chose that the stage keeps from one session to the next, in a section of its own of the project's
 * `GameUserSettings.ini`. It is no `UGameUserSettings`, which saves and applies the window's size and the scalability
 * with it: the stage's command line sets those.
 */
UCLASS(Config = GameUserSettings)
class UPerihelionKeptSettings : public UObject
{
	GENERATED_BODY()

public:
	/**
	 * Whether the show's flashes are softened to glows (`FPerihelionFlashes::bAreSoftened`).
	 */
	UPROPERTY(Config)
	bool bAreFlashesSoftened = false;
};

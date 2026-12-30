#pragma once

#include "CoreMinimal.h"

#include "StagePart.h"

#include "ScreenSpillPart.generated.h"

class URectLightComponent;

/**
 * The screens' light on the front rows in the opening, where it is all the audience has: a soft light over the middle
 * of the rows that follows the LED wall's picture, and one over either side that follows the wings'. The hall's own
 * bounce (Lumen) trails the pictures by frames, so that a cut to black would never be black. They shine from above,
 * on the heads and hands the Views look at from behind, and leave no shaft in the haze. In the show they are out.
 */
UCLASS()
class UPerihelionScreenSpillPart : public UPerihelionStagePart
{
	GENERATED_BODY()

public:
	/**
	 * Gives each light its screens' picture as the frame has it.
	 */
	void ShowFrame(const Perihelion::FShowFrame& Frame) override;

protected:
	/**
	 * Hangs the three lights.
	 */
	void Build() override;

private:
	/**
	 * The lights, from the left to the right.
	 */
	UPROPERTY()
	TArray<TObjectPtr<URectLightComponent>> Lights;
};

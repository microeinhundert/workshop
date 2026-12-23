#pragma once

#include "StagePart.h"

#include "HallPart.generated.h"

/**
 * The hall: the building round the stage, its roof, its walls and its stands, placed from the design sheet
 * (`HallLayout`). Nothing of it moves with the show.
 */
UCLASS()
class UPerihelionHallPart : public UPerihelionStagePart
{
	GENERATED_BODY()

protected:
	/**
	 * Places every mesh of the hall, one instanced piece each, and the lights that burn in its ways in.
	 */
	virtual void Build() override;
};

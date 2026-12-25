#pragma once

#include "Components/ActorComponent.h"

#include "Screens/ScreenDrawing.h"

#include "ScreenCanvas.generated.h"

class ISceneViewExtension;
class UTextureRenderTarget2D;

/**
 * Draws the screens' content into the atlas (`ScreenAtlas.h`) before anything else of a frame, so all that shows it or
 * is lit by it reads the picture of the same moment.
 */
UCLASS(MinimalAPI)
class UPerihelionScreenCanvas : public UActorComponent
{
	GENERATED_BODY()

public:
	/**
	 * Draws what the screens show from the next frame on; nothing, with an error in the log, where the Generator has
	 * not written the atlas.
	 */
	void Show(Perihelion::FScreenDrawing&& Drawing);

	/**
	 * Lets the pass go.
	 */
	void EndPlay(const EEndPlayReason::Type Reason) override;

private:
	/**
	 * The atlas: linear light, 1 for a panel's full white, with mips; none before the first picture.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UTextureRenderTarget2D> Atlas;

	/**
	 * What draws it in each frame.
	 */
	TSharedPtr<ISceneViewExtension, ESPMode::ThreadSafe> Pass;
};

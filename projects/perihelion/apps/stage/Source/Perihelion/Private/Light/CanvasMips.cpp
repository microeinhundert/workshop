#include "CanvasMips.h"

#include "Engine/Canvas.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Kismet/KismetRenderingLibrary.h"

namespace Perihelion::CanvasMips
{
	void FSchedule::Drew(const uint64 Frame)
	{
		DrawnFrame = Frame;
	}

	bool FSchedule::IsDue(const uint64 Frame) const
	{
		return DrawnFrame.IsSet() && Frame > *DrawnFrame;
	}

	void FSchedule::Built()
	{
		DrawnFrame.Reset();
	}

	void Draw(UObject& WorldContext, UTextureRenderTarget2D& Target, FSchedule& Schedule, const TFunctionRef<void(UCanvas& Canvas, const FVector2D& Size)>& Paint)
	{
		UCanvas* Canvas = nullptr;
		FVector2D Size;
		FDrawToRenderTargetContext Context;
		UKismetRenderingLibrary::BeginDrawCanvasToRenderTarget(&WorldContext, &Target, Canvas, Size, Context);

		if (Canvas)
		{
			Paint(*Canvas, Size);
		}

		UKismetRenderingLibrary::EndDrawCanvasToRenderTarget(&WorldContext, Context);
		Target.UpdateResourceImmediate(false);
		Schedule.Drew(GFrameCounter);
	}

	void BuildDue(UTextureRenderTarget2D& Target, FSchedule& Schedule)
	{
		if (Schedule.IsDue(GFrameCounter))
		{
			Target.UpdateResourceImmediate(false);
			Schedule.Built();
		}
	}
}

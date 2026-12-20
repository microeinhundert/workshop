#include "Venue/DisplayFrame.h"

#include "VenueLayout.h"

namespace Perihelion::VenueModels
{
	FPlanModel DisplayFrame(const double Width, const double Height)
	{
		const FVector2D Outline = VenueLayout::DisplayFrameOutline({.Width = Width, .Height = Height});
		const int32 Columns = FMath::CeilToInt32(Width);
		const int32 Rows = FMath::CeilToInt32(Height);
		FPlanModel Frame = FPlanModel::ForStructure();

		Frame.Block(FVector(0.0, 0.0, -0.116), FVector(Outline.X, Outline.Y, 0.204), 0.028, FinishMaterialId(EFinish::Matte));

		for (const double Side : {-1.0, 1.0})
		{
			const double EdgeX = Side * (Width / 2.0 + 0.019);
			const double EdgeY = Side * (Height / 2.0 + 0.021);

			Frame.Rod(FVector(EdgeX, -Height / 2.0, 0.006), FVector(EdgeX, Height / 2.0, 0.006), 0.017, FinishMaterialId(EFinish::MachinedTrim));
			Frame.Rod(FVector(-Width / 2.0, EdgeY, 0.0), FVector(Width / 2.0, EdgeY, 0.0), 0.021, FinishMaterialId(EFinish::MachinedTrim));
		}

		for (int32 Column = 0; Column < Columns; ++Column)
		{
			Frame.Block(FVector(Column + 0.5 - Width / 2.0, 0.0, -0.235), FVector(0.06, Height, 0.073), 0.0, FinishMaterialId(EFinish::CoatedBody));
		}

		for (int32 Row = 0; Row < Rows; ++Row)
		{
			Frame.Block(FVector(0.0, Row + 0.5 - Height / 2.0, -0.25), FVector(Width, 0.052, 0.095), 0.0, FinishMaterialId(EFinish::CoatedBody));
		}

		for (int32 Column = 0; Column < Columns; ++Column)
		{
			for (int32 Row = 0; Row < Rows; ++Row)
			{
				Frame.Block(FVector(Column + 0.5 - Width / 2.0, Row + 0.5 - Height / 2.0, -0.3035), FVector(0.15, 0.15, 0.012), 0.0, FinishMaterialId(EFinish::MachinedTrim));
			}
		}

		return Frame;
	}
}

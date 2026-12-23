#include "Crowd/People/SampledForm.h"

#include "Async/ParallelFor.h"

namespace Perihelion
{
	FSampledForm::FSampledForm(const FormMesher::FForm& Form, const FBox& Bounds, const double CellSize)
	{
		const FVector Size = Bounds.GetSize() / CellSize;
		// A sample past the box on each side lets its last cell be read between samples too.
		const UE::Geometry::FVector3i Cells(FMath::CeilToInt32(Size.X) + 2, FMath::CeilToInt32(Size.Y) + 2, FMath::CeilToInt32(Size.Z) + 2);
		Grid.Resize(Cells.X, Cells.Y, Cells.Z);
		ParallelFor(Cells.Z, [&](const int32 Up) {
			for (int32 Along = 0; Along < Cells.Y; ++Along)
			{
				for (int32 Across = 0; Across < Cells.X; ++Across)
				{
					Grid[UE::Geometry::FVector3i(Across, Along, Up)] = static_cast<float>(Form(Bounds.Min + CellSize * FVector(Across, Along, Up)));
				}
			}
		});
		Between = MakeUnique<FInterpolant>(&Grid, Bounds.Min, CellSize, Cells);
		Between->Outside = 100.0;
	}

	double FSampledForm::Distance(const FVector& Point) const
	{
		return Between->Value(Point);
	}

	FVector FSampledForm::Out(const FVector& Point) const
	{
		return Between->Gradient(Point).GetSafeNormal();
	}
}

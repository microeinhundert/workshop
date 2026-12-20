#include "Kernel/Earcut.h"

namespace Perihelion::Earcut
{
	namespace
	{
		/** A vertex of earcut's doubly linked ring, with its place on the z-order curve; links are indices into the nodes, `INDEX_NONE` for none. */
		struct FNode
		{
			int32 Index = 0;
			double X = 0.0;
			double Y = 0.0;
			int32 Prev = INDEX_NONE;
			int32 Next = INDEX_NONE;
			int32 Z = 0;
			int32 PrevZ = INDEX_NONE;
			int32 NextZ = INDEX_NONE;
			bool bIsSteiner = false;
		};

		/** earcut 3 as three.js r179 bundles it, function for function, without holes. */
		class FTriangulation
		{
		public:
			TArray<int32> Run(const TArray<double>& Data)
			{
				const int32 OuterLength = Data.Num();
				int32 Outer = LinkedList(Data, 0, OuterLength, true);

				if (Outer == INDEX_NONE || N(Outer).Next == N(Outer).Prev)
				{
					return Triangles;
				}

				double MinX = 0.0;
				double MinY = 0.0;
				double InverseSize = 0.0;

				if (Data.Num() > 80 * Dimensions)
				{
					// three.js's bundle starts the box at infinity and from the second point, so the first point does not count.
					MinX = TNumericLimits<double>::Max();
					MinY = TNumericLimits<double>::Max();
					double MaxX = -TNumericLimits<double>::Max();
					double MaxY = -TNumericLimits<double>::Max();

					for (int32 Coordinate = Dimensions; Coordinate < OuterLength; Coordinate += Dimensions)
					{
						const double X = Data[Coordinate];
						const double Y = Data[Coordinate + 1];
						MinX = FMath::Min(MinX, X);
						MinY = FMath::Min(MinY, Y);
						MaxX = FMath::Max(MaxX, X);
						MaxY = FMath::Max(MaxY, Y);
					}

					InverseSize = FMath::Max(MaxX - MinX, MaxY - MinY);
					InverseSize = InverseSize == 0.0 ? 0.0 : 32767.0 / InverseSize;
				}

				EarcutLinked(Outer, MinX, MinY, InverseSize, 0);

				return Triangles;
			}

		private:
			static constexpr int32 Dimensions = 2;

			TArray<FNode> Nodes;

			TArray<int32> Triangles;

			FNode& N(const int32 Node)
			{
				return Nodes[Node];
			}

			int32 LinkedList(const TArray<double>& Data, const int32 Start, const int32 End, const bool bIsClockwise)
			{
				int32 Last = INDEX_NONE;

				if (bIsClockwise == (SignedArea(Data, Start, End) > 0.0))
				{
					for (int32 Coordinate = Start; Coordinate < End; Coordinate += Dimensions)
					{
						Last = InsertNode(Coordinate / Dimensions, Data[Coordinate], Data[Coordinate + 1], Last);
					}
				}
				else
				{
					for (int32 Coordinate = End - Dimensions; Coordinate >= Start; Coordinate -= Dimensions)
					{
						Last = InsertNode(Coordinate / Dimensions, Data[Coordinate], Data[Coordinate + 1], Last);
					}
				}

				if (Last != INDEX_NONE && Equals(Last, N(Last).Next))
				{
					RemoveNode(Last);
					Last = N(Last).Next;
				}

				return Last;
			}

			int32 FilterPoints(const int32 Start, int32 End = INDEX_NONE)
			{
				if (Start == INDEX_NONE)
				{
					return Start;
				}
				if (End == INDEX_NONE)
				{
					End = Start;
				}

				int32 Point = Start;
				bool bAgain = false;

				do
				{
					bAgain = false;

					if (!N(Point).bIsSteiner && (Equals(Point, N(Point).Next) || Area(N(Point).Prev, Point, N(Point).Next) == 0.0))
					{
						RemoveNode(Point);
						Point = End = N(Point).Prev;

						if (Point == N(Point).Next)
						{
							break;
						}

						bAgain = true;
					}
					else
					{
						Point = N(Point).Next;
					}
				} while (bAgain || Point != End);

				return End;
			}

			void EarcutLinked(int32 Ear, const double MinX, const double MinY, const double InverseSize, const int32 Pass)
			{
				if (Ear == INDEX_NONE)
				{
					return;
				}

				if (Pass == 0 && InverseSize != 0.0)
				{
					IndexCurve(Ear, MinX, MinY, InverseSize);
				}

				int32 Stop = Ear;

				while (N(Ear).Prev != N(Ear).Next)
				{
					const int32 Prev = N(Ear).Prev;
					const int32 Next = N(Ear).Next;

					if (InverseSize != 0.0 ? IsEarHashed(Ear, MinX, MinY, InverseSize) : IsEar(Ear))
					{
						Triangles.Append({N(Prev).Index, N(Ear).Index, N(Next).Index});
						RemoveNode(Ear);
						Ear = N(Next).Next;
						Stop = N(Next).Next;

						continue;
					}

					Ear = Next;

					if (Ear == Stop)
					{
						if (Pass == 0)
						{
							EarcutLinked(FilterPoints(Ear), MinX, MinY, InverseSize, 1);
						}
						else if (Pass == 1)
						{
							Ear = CureLocalIntersections(FilterPoints(Ear));
							EarcutLinked(Ear, MinX, MinY, InverseSize, 2);
						}
						else if (Pass == 2)
						{
							SplitEarcut(Ear, MinX, MinY, InverseSize);
						}

						break;
					}
				}
			}

			bool IsEar(const int32 Ear)
			{
				const FNode& A = N(N(Ear).Prev);
				const FNode& B = N(Ear);
				const FNode& C = N(N(Ear).Next);

				if (Area(N(Ear).Prev, Ear, N(Ear).Next) >= 0.0)
				{
					return false;
				}

				const double X0 = FMath::Min3(A.X, B.X, C.X);
				const double Y0 = FMath::Min3(A.Y, B.Y, C.Y);
				const double X1 = FMath::Max3(A.X, B.X, C.X);
				const double Y1 = FMath::Max3(A.Y, B.Y, C.Y);
				int32 Point = C.Next;

				while (Point != B.Prev)
				{
					const FNode& P = N(Point);

					if (P.X >= X0 && P.X <= X1 && P.Y >= Y0 && P.Y <= Y1 && PointInTriangleExceptFirst(A.X, A.Y, B.X, B.Y, C.X, C.Y, P.X, P.Y) && Area(P.Prev, Point, P.Next) >= 0.0)
					{
						return false;
					}

					Point = P.Next;
				}

				return true;
			}

			bool IsEarHashed(const int32 Ear, const double MinX, const double MinY, const double InverseSize)
			{
				const int32 APoint = N(Ear).Prev;
				const int32 CPoint = N(Ear).Next;
				const FNode& A = N(APoint);
				const FNode& B = N(Ear);
				const FNode& C = N(CPoint);

				if (Area(APoint, Ear, CPoint) >= 0.0)
				{
					return false;
				}

				const double X0 = FMath::Min3(A.X, B.X, C.X);
				const double Y0 = FMath::Min3(A.Y, B.Y, C.Y);
				const double X1 = FMath::Max3(A.X, B.X, C.X);
				const double Y1 = FMath::Max3(A.Y, B.Y, C.Y);
				const int32 MinZ = ZOrder(X0, Y0, MinX, MinY, InverseSize);
				const int32 MaxZ = ZOrder(X1, Y1, MinX, MinY, InverseSize);
				int32 Previous = B.PrevZ;
				int32 Following = B.NextZ;

				const auto Blocks = [&](const int32 Point) {
					const FNode& P = N(Point);

					return P.X >= X0 && P.X <= X1 && P.Y >= Y0 && P.Y <= Y1 && Point != APoint && Point != CPoint && PointInTriangleExceptFirst(A.X, A.Y, B.X, B.Y, C.X, C.Y, P.X, P.Y) && Area(P.Prev, Point, P.Next) >= 0.0;
				};

				while (Previous != INDEX_NONE && N(Previous).Z >= MinZ && Following != INDEX_NONE && N(Following).Z <= MaxZ)
				{
					if (Blocks(Previous))
					{
						return false;
					}

					Previous = N(Previous).PrevZ;

					if (Blocks(Following))
					{
						return false;
					}

					Following = N(Following).NextZ;
				}

				while (Previous != INDEX_NONE && N(Previous).Z >= MinZ)
				{
					if (Blocks(Previous))
					{
						return false;
					}

					Previous = N(Previous).PrevZ;
				}

				while (Following != INDEX_NONE && N(Following).Z <= MaxZ)
				{
					if (Blocks(Following))
					{
						return false;
					}

					Following = N(Following).NextZ;
				}

				return true;
			}

			int32 CureLocalIntersections(int32 Start)
			{
				int32 Point = Start;

				do
				{
					const int32 A = N(Point).Prev;
					const int32 B = N(N(Point).Next).Next;

					if (!Equals(A, B) && Intersects(A, Point, N(Point).Next, B) && LocallyInside(A, B) && LocallyInside(B, A))
					{
						Triangles.Append({N(A).Index, N(Point).Index, N(B).Index});
						RemoveNode(Point);
						RemoveNode(N(Point).Next);
						Point = Start = B;
					}

					Point = N(Point).Next;
				} while (Point != Start);

				return FilterPoints(Point);
			}

			void SplitEarcut(const int32 Start, const double MinX, const double MinY, const double InverseSize)
			{
				int32 A = Start;

				do
				{
					int32 B = N(N(A).Next).Next;

					while (B != N(A).Prev)
					{
						if (N(A).Index != N(B).Index && IsValidDiagonal(A, B))
						{
							int32 C = SplitPolygon(A, B);
							A = FilterPoints(A, N(A).Next);
							C = FilterPoints(C, N(C).Next);
							EarcutLinked(A, MinX, MinY, InverseSize, 0);
							EarcutLinked(C, MinX, MinY, InverseSize, 0);

							return;
						}

						B = N(B).Next;
					}

					A = N(A).Next;
				} while (A != Start);
			}

			void IndexCurve(const int32 Start, const double MinX, const double MinY, const double InverseSize)
			{
				int32 Point = Start;

				do
				{
					FNode& P = N(Point);

					if (P.Z == 0)
					{
						P.Z = ZOrder(P.X, P.Y, MinX, MinY, InverseSize);
					}

					P.PrevZ = P.Prev;
					P.NextZ = P.Next;
					Point = P.Next;
				} while (Point != Start);

				N(N(Point).PrevZ).NextZ = INDEX_NONE;
				N(Point).PrevZ = INDEX_NONE;
				SortLinked(Point);
			}

			int32 SortLinked(int32 List)
			{
				int32 Merges = 0;
				int32 InSize = 1;

				do
				{
					int32 P = List;
					int32 Tail = INDEX_NONE;
					List = INDEX_NONE;
					Merges = 0;

					while (P != INDEX_NONE)
					{
						++Merges;
						int32 Q = P;
						int32 PSize = 0;

						for (int32 Step = 0; Step < InSize; ++Step)
						{
							++PSize;
							Q = N(Q).NextZ;

							if (Q == INDEX_NONE)
							{
								break;
							}
						}

						int32 QSize = InSize;

						while (PSize > 0 || (QSize > 0 && Q != INDEX_NONE))
						{
							int32 Taken = INDEX_NONE;

							if (PSize != 0 && (QSize == 0 || Q == INDEX_NONE || N(P).Z <= N(Q).Z))
							{
								Taken = P;
								P = N(P).NextZ;
								--PSize;
							}
							else
							{
								Taken = Q;
								Q = N(Q).NextZ;
								--QSize;
							}

							if (Tail != INDEX_NONE)
							{
								N(Tail).NextZ = Taken;
							}
							else
							{
								List = Taken;
							}

							N(Taken).PrevZ = Tail;
							Tail = Taken;
						}

						P = Q;
					}

					N(Tail).NextZ = INDEX_NONE;
					InSize *= 2;
				} while (Merges > 1);

				return List;
			}

			static int32 ZOrder(const double X, const double Y, const double MinX, const double MinY, const double InverseSize)
			{
				// JavaScript's `| 0` truncates toward zero into 32 bits; the bit interleaving runs on those 32 bits.
				uint32 Xi = static_cast<uint32>(static_cast<int32>((X - MinX) * InverseSize));
				uint32 Yi = static_cast<uint32>(static_cast<int32>((Y - MinY) * InverseSize));

				Xi = (Xi | (Xi << 8)) & 0x00FF00FF;
				Xi = (Xi | (Xi << 4)) & 0x0F0F0F0F;
				Xi = (Xi | (Xi << 2)) & 0x33333333;
				Xi = (Xi | (Xi << 1)) & 0x55555555;
				Yi = (Yi | (Yi << 8)) & 0x00FF00FF;
				Yi = (Yi | (Yi << 4)) & 0x0F0F0F0F;
				Yi = (Yi | (Yi << 2)) & 0x33333333;
				Yi = (Yi | (Yi << 1)) & 0x55555555;

				return static_cast<int32>(Xi | (Yi << 1));
			}

			static bool PointInTriangle(const double Ax, const double Ay, const double Bx, const double By, const double Cx, const double Cy, const double Px, const double Py)
			{
				return (Cx - Px) * (Ay - Py) >= (Ax - Px) * (Cy - Py) && (Ax - Px) * (By - Py) >= (Bx - Px) * (Ay - Py) && (Bx - Px) * (Cy - Py) >= (Cx - Px) * (By - Py);
			}

			static bool PointInTriangleExceptFirst(const double Ax, const double Ay, const double Bx, const double By, const double Cx, const double Cy, const double Px, const double Py)
			{
				return (Ax != Px || Ay != Py) && PointInTriangle(Ax, Ay, Bx, By, Cx, Cy, Px, Py);
			}

			bool IsValidDiagonal(const int32 A, const int32 B)
			{
				const FNode& NodeA = N(A);
				const FNode& NodeB = N(B);

				return N(NodeA.Next).Index != NodeB.Index && N(NodeA.Prev).Index != NodeB.Index && !IntersectsPolygon(A, B) &&
					   ((LocallyInside(A, B) && LocallyInside(B, A) && MiddleInside(A, B) && (Area(NodeA.Prev, A, NodeB.Prev) != 0.0 || Area(A, NodeB.Prev, B) != 0.0)) ||
						   (Equals(A, B) && Area(NodeA.Prev, A, NodeA.Next) > 0.0 && Area(NodeB.Prev, B, NodeB.Next) > 0.0));
			}

			double Area(const int32 P, const int32 Q, const int32 R)
			{
				const FNode& NodeP = N(P);
				const FNode& NodeQ = N(Q);
				const FNode& NodeR = N(R);

				return (NodeQ.Y - NodeP.Y) * (NodeR.X - NodeQ.X) - (NodeQ.X - NodeP.X) * (NodeR.Y - NodeQ.Y);
			}

			bool Equals(const int32 P, const int32 Q)
			{
				return N(P).X == N(Q).X && N(P).Y == N(Q).Y;
			}

			bool Intersects(const int32 P1, const int32 Q1, const int32 P2, const int32 Q2)
			{
				const int32 O1 = Sign(Area(P1, Q1, P2));
				const int32 O2 = Sign(Area(P1, Q1, Q2));
				const int32 O3 = Sign(Area(P2, Q2, P1));
				const int32 O4 = Sign(Area(P2, Q2, Q1));

				return (O1 != O2 && O3 != O4) || (O1 == 0 && OnSegment(P1, P2, Q1)) || (O2 == 0 && OnSegment(P1, Q2, Q1)) || (O3 == 0 && OnSegment(P2, P1, Q2)) || (O4 == 0 && OnSegment(P2, Q1, Q2));
			}

			bool OnSegment(const int32 P, const int32 Q, const int32 R)
			{
				const FNode& NodeP = N(P);
				const FNode& NodeQ = N(Q);
				const FNode& NodeR = N(R);

				return NodeQ.X <= FMath::Max(NodeP.X, NodeR.X) && NodeQ.X >= FMath::Min(NodeP.X, NodeR.X) && NodeQ.Y <= FMath::Max(NodeP.Y, NodeR.Y) && NodeQ.Y >= FMath::Min(NodeP.Y, NodeR.Y);
			}

			static int32 Sign(const double Value)
			{
				return Value > 0.0 ? 1 : Value < 0.0 ? -1 : 0;
			}

			bool IntersectsPolygon(const int32 A, const int32 B)
			{
				int32 Point = A;

				do
				{
					const int32 Next = N(Point).Next;

					if (N(Point).Index != N(A).Index && N(Next).Index != N(A).Index && N(Point).Index != N(B).Index && N(Next).Index != N(B).Index && Intersects(Point, Next, A, B))
					{
						return true;
					}

					Point = Next;
				} while (Point != A);

				return false;
			}

			bool LocallyInside(const int32 A, const int32 B)
			{
				const FNode& NodeA = N(A);

				return Area(NodeA.Prev, A, NodeA.Next) < 0.0 ? Area(A, B, NodeA.Next) >= 0.0 && Area(A, NodeA.Prev, B) >= 0.0 : Area(A, B, NodeA.Prev) < 0.0 || Area(A, NodeA.Next, B) < 0.0;
			}

			bool MiddleInside(const int32 A, const int32 B)
			{
				int32 Point = A;
				bool bIsInside = false;
				const double Px = (N(A).X + N(B).X) / 2.0;
				const double Py = (N(A).Y + N(B).Y) / 2.0;

				do
				{
					const FNode& P = N(Point);
					const FNode& Next = N(P.Next);

					if ((P.Y > Py) != (Next.Y > Py) && Next.Y != P.Y && Px < (Next.X - P.X) * (Py - P.Y) / (Next.Y - P.Y) + P.X)
					{
						bIsInside = !bIsInside;
					}

					Point = P.Next;
				} while (Point != A);

				return bIsInside;
			}

			int32 SplitPolygon(const int32 A, const int32 B)
			{
				const int32 A2 = CreateNode(N(A).Index, N(A).X, N(A).Y);
				const int32 B2 = CreateNode(N(B).Index, N(B).X, N(B).Y);
				const int32 AfterA = N(A).Next;
				const int32 BeforeB = N(B).Prev;

				N(A).Next = B;
				N(B).Prev = A;
				N(A2).Next = AfterA;
				N(AfterA).Prev = A2;
				N(B2).Next = A2;
				N(A2).Prev = B2;
				N(BeforeB).Next = B2;
				N(B2).Prev = BeforeB;

				return B2;
			}

			int32 InsertNode(const int32 Index, const double X, const double Y, const int32 Last)
			{
				const int32 Point = CreateNode(Index, X, Y);

				if (Last == INDEX_NONE)
				{
					N(Point).Prev = Point;
					N(Point).Next = Point;
				}
				else
				{
					N(Point).Next = N(Last).Next;
					N(Point).Prev = Last;
					N(N(Last).Next).Prev = Point;
					N(Last).Next = Point;
				}

				return Point;
			}

			void RemoveNode(const int32 Point)
			{
				const FNode P = N(Point);

				N(P.Next).Prev = P.Prev;
				N(P.Prev).Next = P.Next;

				if (P.PrevZ != INDEX_NONE)
				{
					N(P.PrevZ).NextZ = P.NextZ;
				}
				if (P.NextZ != INDEX_NONE)
				{
					N(P.NextZ).PrevZ = P.PrevZ;
				}
			}

			int32 CreateNode(const int32 Index, const double X, const double Y)
			{
				return Nodes.Add({.Index = Index, .X = X, .Y = Y});
			}

			static double SignedArea(const TArray<double>& Data, const int32 Start, const int32 End)
			{
				double Sum = 0.0;

				for (int32 I = Start, J = End - Dimensions; I < End; I += Dimensions)
				{
					Sum += (Data[J] - Data[I]) * (Data[I + 1] + Data[J + 1]);
					J = I;
				}

				return Sum;
			}
		};
	}

	TArray<int32> Triangulate(const TConstArrayView<FVector2D> Polygon)
	{
		int32 Count = Polygon.Num();

		if (Count > 2 && Polygon[Count - 1] == Polygon[0])
		{
			--Count;
		}

		TArray<double> Data;
		Data.Reserve(Count * 2);

		for (int32 Point = 0; Point < Count; ++Point)
		{
			Data.Add(Polygon[Point].X);
			Data.Add(Polygon[Point].Y);
		}

		return FTriangulation().Run(Data);
	}
}

#pragma once

#include "CoreMinimal.h"
#include "Brushes/SlateColorBrush.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "Fonts/SlateFontInfo.h"
#include "Widgets/SLeafWidget.h"
#include "Core/JawSim.h"

/** Everything the screen text needs. The world fills it in every frame. */
struct FJawHudState
{
	const jaw::Sim* Sim = nullptr;
	int32 Best = 0;
	bool bPlayed = false, bNewBest = false, bMuted = false, bMaterialsMissing = false;
	FString Toast; bool bToastBad = false; double ToastTime = -9.0;
	struct FMark { FVector2f At; bool bMeg; };
	TArray<FMark> Marks;                       // warnings, 0..1 across the screen
	FVector2f Mouse = FVector2f(-1.f, -1.f);   // 0..1 across the screen
	FSlateRect StartButton, SoundButton;       // written by the widget, 0..1 across the screen
	static bool Hit(const FSlateRect& R, const FVector2f& P) { return P.X >= R.Left && P.X <= R.Right && P.Y >= R.Top && P.Y <= R.Bottom; }
};

class SJawHud : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SJawHud) {}
		SLATE_ARGUMENT(TSharedPtr<FJawHudState>, State)
	SLATE_END_ARGS()

	void Construct(const FArguments& InArgs);
	virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D(640.0, 360.0); }
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& AllottedGeometry, const FSlateRect& MyCullingRect, FSlateWindowElementList& OutDrawElements, int32 LayerId, const FWidgetStyle& InWidgetStyle, bool bParentEnabled) const override;

private:
	struct FPen;
	void PaintRide(FPen& Pen) const;
	void PaintMenu(FPen& Pen) const;

	TSharedPtr<FJawHudState> State;
	TSharedPtr<const FCompositeFont> TitleFont, TextFont;
	FSlateColorBrush Square = FSlateColorBrush(FLinearColor::White);
	FSlateRoundedBoxBrush Soft = FSlateRoundedBoxBrush(FLinearColor::White, 8.f);
	FSlateRoundedBoxBrush Round = FSlateRoundedBoxBrush(FLinearColor::White, 100.f);
};

"use client";

import { useEffect, useRef } from "react";
import { BASE } from "../basePath";
import { BOTTOM_SHEET, COLOR, PRIMITIVE, RADIUS, SPACE, TYPE } from "./designTokens";
import { GRID_LAYOUT_OPTIONS, type GridOrient } from "./layoutRules";
import { SHEET_INSET, useSheetBottomInset } from "./sideRail";

// ============================================================================
// '화면 구성' 시트 — 배치 그림을 눌러 고른다
// ============================================================================
// Figma "MoDU APP" 의 `34222:47633`(세로) · `34222:42818`(가로)(사용자 지정 2026-12-30: "화면구성 이렇게
// 바꿔줘. 지금은 드래그하잖아"). 예전엔 채널 수를 슬라이더로 끌었고, 같은 시트가
// 안마다 복사돼 있었다. 지금은 모든 안이 이 파일 하나를 쓴다.
//
// 고를 수 있는 배치는 layoutRules 의 GRID_LAYOUT_OPTIONS 다. 바깥으로 내보내는 값은
// 예전처럼 '개수'이고, 화면은 gridForCount 로 같은 표를 보고 깐다.
//
// 지금 떠 있는 방향 하나만 다룬다(사용자 지정 2026-09-18). 반대 방향 값은 안 건드린다.
// 누르는 즉시 뒤 화면이 따라오고, '확인'이면 그대로 닫힌다. X(사용자 지정
// 2026-12-30)나 바깥(딤)을 누르면 시트를 열었을 때 값으로 되돌리고 닫는다.
// ============================================================================

export type OrientCounts = { portrait: number | null; landscape: number | null };

/** 배치 그림 치수. 시안이 방향마다 다르게 그려 놨다. */
const THUMB = {
  portrait: { w: 52, h: 72, border: 2, padding: 3.6, gap: 2.7, radius: 5.4 },
  landscape: { w: 52, h: 40, border: 1.333, padding: 2.667, gap: 2, radius: 4 },
} as const;
/** 가로 화면에서 배치 그림 줄의 폭 — 이 안에서 양 끝으로 벌린다. */
const LANDSCAPE_ROW_W = 344;

export default function LayoutConfigSheet({
  open,
  selected,
  current,
  only,
  maxCount,
  onClose,
  onPreview,
}: {
  open: boolean;
  /** 방향별로 사용자가 직접 고른 개수. null 이면 그 방향은 '자동'. */
  selected: OrientCounts;
  /** 지금 화면에 실제로 깔린 개수. 목록에 없는 값이면 아무것도 안 골라진 상태다. */
  current: number;
  /** 지금 떠 있는 화면의 방향. */
  only: GridOrient;
  /** 고를 수 있는 최대 채널 수(카메라 대수). 넘는 배치는 뒤가 빈 타일이라 뺀다. */
  maxCount?: number;
  onClose: () => void;
  /** 고를 때마다 즉시 호출 — 화면이 바로 따라온다. */
  onPreview: (counts: OrientCounts) => void;
}) {
  const bottomInset = useSheetBottomInset();
  const landscape = only === "landscape";
  const thumb = THUMB[only];
  const base = GRID_LAYOUT_OPTIONS[only];
  const fitted = maxCount
    ? base.filter((o) => o.cols * o.rows <= maxCount)
    : base;
  const options = fitted.length ? fitted : base.slice(0, 1);

  // 시트를 열었을 때의 값 — X·딤으로 닫으면 이 값으로 되돌린다.
  const originalRef = useRef<OrientCounts>(selected);
  useEffect(() => {
    if (open) originalRef.current = selected;
    // 고를 때마다 selected 가 바뀌므로 '열리는 순간'에만 담는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const cancel = () => {
    onPreview(originalRef.current);
    onClose();
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 z-30"
      aria-hidden={!open}
      inert={!open}
    >
      {/* 배경 딤 */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ease-out ${
          open ? "pointer-events-auto" : ""
        }`}
        style={{ backgroundColor: "rgba(0,0,0,0.5)", opacity: open ? 1 : 0 }}
        onClick={cancel}
      />
      {/* 시트. 기준 컨테이너가 안드로이드 시스템 네비 위에서 끝나 bottom:0 이면
          그 바로 위에 붙는다. */}
      <div
        className={`absolute left-0 right-[var(--sheet-right,0px)] mx-auto flex max-h-[90%] w-full max-w-[480px] flex-col overflow-y-auto shadow-2xl transition-transform duration-300 ease-out ${
          open ? "pointer-events-auto" : ""
        }`}
        style={{
          bottom: 0,
          backgroundColor: BOTTOM_SHEET.bg,
          borderTopLeftRadius: `${BOTTOM_SHEET.radiusTop}px`,
          borderTopRightRadius: `${BOTTOM_SHEET.radiusTop}px`,
          padding: `${SPACE.s20}px ${SPACE.s20}px calc(${SPACE.s20}px + ${bottomInset})`,
          paddingRight: `calc(${SPACE.s20}px + ${SHEET_INSET})`,
          transform: open ? "translateY(0%)" : "translateY(100%)",
          // 닫혔을 땐 그림자를 끈다 — 시트 윗변이 화면 하단에 걸쳐 그림자가
          // 화면 안쪽으로 새어 올라온다(OptionSheet 와 같은 이유).
          boxShadow: open ? undefined : "none",
        }}
      >
        <div className="flex flex-none items-center justify-between">
          <h2
            style={{
              fontSize: `${BOTTOM_SHEET.titleFontSize}px`,
              fontWeight: BOTTOM_SHEET.titleFontWeight,
              lineHeight: TYPE.leading,
              color: BOTTOM_SHEET.titleColor,
            }}
          >
            화면 구성
          </h2>
          <button
            type="button"
            aria-label="닫기"
            onClick={cancel}
            className="flex flex-none items-center justify-center"
            style={{
              width: `${BOTTOM_SHEET.closeSize}px`,
              height: `${BOTTOM_SHEET.closeSize}px`,
            }}
          >
            <img
              src={`${BASE}/close.svg`}
              alt=""
              style={{
                width: `${BOTTOM_SHEET.closeSize}px`,
                height: `${BOTTOM_SHEET.closeSize}px`,
              }}
            />
          </button>
        </div>

        <div
          role="radiogroup"
          aria-label="화면 구성"
          className={`mx-auto flex w-full flex-none items-center ${
            landscape ? "justify-between" : "justify-center"
          }`}
          style={{
            marginTop: `${BOTTOM_SHEET.contentGap}px`,
            maxWidth: landscape ? `${LANDSCAPE_ROW_W}px` : undefined,
            columnGap: landscape ? undefined : `${SPACE.s40}px`,
          }}
        >
          {options.map(({ cols, rows }) => {
            const count = cols * rows;
            const on = count === current;
            return (
              <button
                key={count}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={`${cols}x${rows}, ${count}채널`}
                onClick={() => onPreview({ ...selected, [only]: count })}
                className="flex flex-col items-center"
                style={{ gap: `${SPACE.s8}px` }}
              >
                <span
                  aria-hidden
                  className="grid"
                  style={{
                    width: `${thumb.w}px`,
                    height: `${thumb.h}px`,
                    padding: `${thumb.padding}px`,
                    gap: `${thumb.gap}px`,
                    border: `${thumb.border}px solid ${
                      on ? PRIMITIVE.blue400 : PRIMITIVE.gray200
                    }`,
                    borderRadius: `${thumb.radius}px`,
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: count }, (_, i) => (
                    <span
                      key={i}
                      style={{
                        backgroundColor: on
                          ? PRIMITIVE.blue400
                          : PRIMITIVE.gray100,
                      }}
                    />
                  ))}
                </span>
                <span
                  style={{
                    fontSize: `${TYPE.size.md}px`,
                    fontWeight: TYPE.weight.medium,
                    lineHeight: TYPE.leading,
                    letterSpacing: "-0.02em",
                    color: on ? COLOR.textAccent : COLOR.textTertiary,
                  }}
                >
                  {cols}x{rows}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full flex-none"
          style={{
            marginTop: `${SPACE.s20}px`,
            height: "48px",
            borderRadius: `${RADIUS.button}px`,
            backgroundColor: PRIMITIVE.blue400,
            color: COLOR.textOnAccent,
            fontSize: `${TYPE.size.lg}px`,
            fontWeight: TYPE.weight.medium,
            letterSpacing: "-0.02em",
          }}
        >
          확인
        </button>
      </div>
    </div>
  );
}

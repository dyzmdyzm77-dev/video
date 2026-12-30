"use client";

import { useEffect, useRef } from "react";
import { BOTTOM_SHEET, COLOR, PRIMITIVE, RADIUS, SPACE, TYPE } from "./designTokens";
import {
  GRID_COUNT_OPTIONS_LANDSCAPE,
  GRID_COUNT_OPTIONS_PORTRAIT,
  bestGridForCount,
} from "./layoutRules";

// ============================================================================
// '화면 구성' 시트 — 배치 그림을 눌러 고른다
// ============================================================================
// Figma "MoDU APP" 의 `34222:47633`(사용자 지정 2026-12-30: "화면구성 이렇게
// 바꿔줘. 지금은 드래그하잖아"). 예전엔 채널 수를 슬라이더로 끌었고, 같은 시트가
// 안마다 복사돼 있었다. 지금은 모든 안이 이 파일 하나를 쓴다.
//
// 정하는 값은 여전히 '개수'다. 그 개수를 몇 열 × 몇 행으로 나눌지는 화면 비율로
// bestGridForCount 가 고르므로, 그림과 이름(1x2 · 2x4)도 같은 함수로 뽑는다 —
// 그래야 그림과 실제로 깔리는 배치가 어긋나지 않는다.
//
// 지금 떠 있는 방향 하나만 다룬다(사용자 지정 2026-09-18). 반대 방향 값은 안 건드린다.
// 누르는 즉시 뒤 화면이 따라오고, '확인'이면 그대로 닫힌다. 취소·닫기 버튼이 없는
// 시안이라 바깥(딤)을 누르면 시트를 열었을 때 값으로 되돌리고 닫는다.
// ============================================================================

export type OrientCounts = { portrait: number | null; landscape: number | null };

/** 배치 그림의 바깥 크기(세로 화면 기준). 가로 화면이면 눕힌다. */
const THUMB_SHORT = 52;
const THUMB_LONG = 72;

export default function LayoutConfigSheet({
  open,
  selected,
  current,
  only,
  ratio,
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
  only: "portrait" | "landscape";
  /** 영상 영역 비율(useGridAreaRatio). 그림의 열×행을 실제 배치와 맞춘다. */
  ratio: number;
  /** 고를 수 있는 최대 채널 수(카메라 대수). 넘는 배치는 뒤가 빈 타일이라 뺀다. */
  maxCount?: number;
  onClose: () => void;
  /** 고를 때마다 즉시 호출 — 화면이 바로 따라온다. */
  onPreview: (counts: OrientCounts) => void;
}) {
  const landscape = only === "landscape";
  const base = landscape
    ? GRID_COUNT_OPTIONS_LANDSCAPE
    : GRID_COUNT_OPTIONS_PORTRAIT;
  const fitted = maxCount ? base.filter((n) => n <= maxCount) : base;
  const options = fitted.length ? fitted : base.slice(0, 1);

  // 시트를 열었을 때의 값 — 딤을 눌러 닫으면 이 값으로 되돌린다.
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
        className={`absolute inset-x-0 mx-auto flex max-h-[90%] w-full max-w-[480px] flex-col overflow-y-auto shadow-2xl transition-transform duration-300 ease-out ${
          open ? "pointer-events-auto" : ""
        }`}
        style={{
          bottom: 0,
          backgroundColor: BOTTOM_SHEET.bg,
          borderTopLeftRadius: `${BOTTOM_SHEET.radiusTop}px`,
          borderTopRightRadius: `${BOTTOM_SHEET.radiusTop}px`,
          padding: `${SPACE.s20}px`,
          transform: open ? "translateY(0%)" : "translateY(100%)",
          // 닫혔을 땐 그림자를 끈다 — 시트 윗변이 화면 하단에 걸쳐 그림자가
          // 화면 안쪽으로 새어 올라온다(OptionSheet 와 같은 이유).
          boxShadow: open ? undefined : "none",
        }}
      >
        <h2
          className="flex-none"
          style={{
            fontSize: `${BOTTOM_SHEET.titleFontSize}px`,
            fontWeight: BOTTOM_SHEET.titleFontWeight,
            lineHeight: TYPE.leading,
            color: BOTTOM_SHEET.titleColor,
          }}
        >
          화면 구성
        </h2>

        <div
          role="radiogroup"
          aria-label="화면 구성"
          className="flex flex-none flex-wrap items-center justify-center"
          style={{
            marginTop: `${BOTTOM_SHEET.contentGap}px`,
            // 가로 화면은 고를 게 다섯이고 그림도 누워 있어 40 이면 두 줄로 넘친다.
            columnGap: `${landscape ? SPACE.s16 : SPACE.s40}px`,
            rowGap: `${SPACE.s16}px`,
          }}
        >
          {options.map((count) => {
            const on = count === current;
            const { cols, rows } = bestGridForCount(count, ratio);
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
                    width: `${landscape ? THUMB_LONG : THUMB_SHORT}px`,
                    height: `${landscape ? THUMB_SHORT : THUMB_LONG}px`,
                    padding: "3.5px",
                    gap: "2.6px",
                    border: `2px solid ${on ? PRIMITIVE.blue400 : PRIMITIVE.gray200}`,
                    borderRadius: "5.4px",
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

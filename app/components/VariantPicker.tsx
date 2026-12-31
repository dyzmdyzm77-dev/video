"use client";

import { BASE } from "../basePath";
import { CONTRACT_SITES } from "./contractSites";
import { type VariantKey } from "./variantRoute";
import { SHEET_INSET, useSheetBottomInset } from "./sideRail";

// 상단 제목을 누르면 뜨는 바텀시트 — **계약처 목록**이다.
//
// 예전엔 개선안(A-1 ~ A-4) 사이를 오가는 '화면안 선택' 시트였다. 내놓는 안이
// A-4 하나로 줄어(variantRoute 의 VISIBLE_VARIANTS) 고를 게 없어졌고, 실제 앱에서
// 이 자리는 계약처를 고르는 곳이라 그걸로 바꿨다(사용자 지정 2026-12-31: "건물 선택
// 바텀시트처럼 해줄 수 있어? 목록은 그냥 계약처로 바꿔주고, 전체 그 부분만 넣어서").
// 안 전환은 기기 위 칩과 좌측 패널에 그대로 있다.
//
// 모양은 사용자가 준 다른 프로토타입(블루스캔)의 '건물 선택' 시트를 재서 옮겼다
// (360 기준): 윗모서리 10 · 제목 20 굵게(위에서 20) · 닫기 24 · 제목 아래 24 ·
// 한 줄 48 · 글자 16 보통 굵기 #333 · 줄 사이 선 없음 · 고른 표시(체크·파랑) 없음 ·
// 아래 40. 누르면 닫힌다 — 거기도 고르면 그냥 돌아간다.
// 파일·컴포넌트 이름과 props 는 그대로 뒀다 — 다섯 안이 전부 이 이름으로 부른다.

const ROWS = ["전체", ...CONTRACT_SITES];

export default function VariantPicker({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
  /** 아래 셋은 '화면안 선택' 시절의 값이다. 지금은 안 쓴다 — 호출부(다섯 안)가
   *  전부 넘기고 있어 시그니처만 남겨 둔다. */
  current?: VariantKey;
  onSelect?: (v: VariantKey) => void;
  platform?: "android" | "ios";
}) {
  const bottomInset = useSheetBottomInset();
  return (
    <div
      className="pointer-events-none absolute inset-0 z-40"
      aria-hidden={!open}
    >
      {/* 배경 딤 */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ease-out ${
          open ? "pointer-events-auto" : ""
        }`}
        style={{ backgroundColor: "rgba(0,0,0,0.5)", opacity: open ? 1 : 0 }}
        onClick={onClose}
      />
      {/* 시트 */}
      <div
        className={`absolute left-0 right-[var(--sheet-right,0px)] mx-auto w-full max-w-[480px] flex max-h-[90%] flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${
          open ? "pointer-events-auto" : ""
        }`}
        style={{
          bottom: 0,
          paddingBottom: bottomInset,
          paddingRight: SHEET_INSET,
          borderTopLeftRadius: "10px",
          borderTopRightRadius: "10px",
          transform: open ? "translateY(0%)" : "translateY(100%)",
          // 닫혔을 땐 그림자를 끈다: 시트 윗변이 화면 하단에 걸쳐 shadow-2xl 이
          // 화면 안쪽 하단 가장자리로 새어 올라오는 걸 막는다.
          boxShadow: open ? undefined : "none",
        }}
      >
        {/* 헤더 — 제목 줄 26, 위 20 · 아래 24. */}
        <div
          className="flex flex-none items-center justify-between"
          style={{ padding: "20px 20px 24px" }}
        >
          <h2
            className="text-[20px] font-bold"
            style={{ lineHeight: "26px", color: "#111111" }}
          >
            계약처
          </h2>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="flex h-6 w-6 items-center justify-center"
          >
            <img src={`${BASE}/close.svg`} alt="" className="h-6 w-6" />
          </button>
        </div>

        {/* 목록 — 길어지면 여기만 구른다. */}
        <div
          className="flex min-h-0 flex-col overflow-y-auto"
          style={{ paddingBottom: "40px" }}
        >
          {ROWS.map((name) => (
            <button
              key={name}
              type="button"
              onClick={onClose}
              className="flex flex-none items-center text-left text-[16px] font-normal"
              style={{ height: "48px", padding: "0 20px", color: "#333333" }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

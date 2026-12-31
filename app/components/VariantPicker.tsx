"use client";

import { useState } from "react";
import { BASE } from "../basePath";
import { BOTTOM_SHEET } from "./designTokens";
import { type VariantKey } from "./variantRoute";
import { SHEET_INSET, useSheetBottomInset } from "./sideRail";

// 상단 제목을 누르면 뜨는 바텀시트 — **서비스 장소** 고르기다.
//
// 이력: '화면안 선택'(A-1 ~ A-4) → 계약처 목록(블루스캔의 '건물 선택' 시트 모양) →
// 지금 모양. 사용자가 Figma 화면을 주며 "이런 식으로 바꿔놔 일단" 이라 했다
// (2026-12-31, node 38680:109246 "9.2 기기 로그인_2 서비스 장소 선택").
// 내용(계약처 둘 · 장소 다섯 · 기기 등록)도 그 화면 그대로 옮겼다.
//
// 치수는 그 노드에서 잰 값이다(360 기준, 시트 윗변에서):
//   머리 72(위아래 24 · 제목 20 굵게 · 닫기 24) → 16 → 계약처 이름 20 굵게 →
//   24 → 장소 줄 40(줄 사이 32) → 다음 계약처까지 36 → … → 아래 32.
//   장소 줄: 동그라미 40(#F2F4F6) 안에 아이콘 28 · 12 · 이름 16 굵게 / 8 / 종류 14
//   #7F7F7F · 오른쪽 끝 24(자물쇠 = 기기 로그인 필요, 체크 = 지금 보는 곳).
// 아이콘은 Figma 에서 내보낸 SVG 다(public/place). 체크·닫기는 같은 그림이 이미
// 있어 그걸 쓴다(check.svg · close.svg).
// 파일·컴포넌트 이름과 props 는 그대로 뒀다 — 다섯 안이 전부 이 이름으로 부른다.

type Place = {
  icon: "apt" | "shop" | "factory" | "building1" | "building2";
  name: string;
  kind: string;
  /** 기기 로그인이 필요한 곳 — 오른쪽에 자물쇠가 서고, 눌러도 안 바뀐다. */
  locked?: boolean;
};

const GROUPS: { name: string; places: Place[]; add?: boolean }[] = [
  {
    name: "에스원 본사(N1234567)",
    places: [
      { icon: "apt", name: "2층 사무실", kind: "NVR(IDIS)", locked: true },
      { icon: "shop", name: "1층 카페", kind: "NVR(IDIS)", locked: true },
      { icon: "factory", name: "8층 사무실", kind: "NVR(IDIS)", locked: true },
    ],
  },
  {
    name: "에스원 강북지사(N1234567)",
    places: [
      { icon: "building2", name: "2층 사무실", kind: "NVR(IDIS)" },
      { icon: "building1", name: "3층 사무실", kind: "NVR(IDIS)" },
    ],
    add: true,
  },
];

const TITLE = "#000000";
const SUB = "#7F7F7F";
const ICON_BG = "#F2F4F6";

/** 줄 왼쪽의 동그라미 — 안의 그림은 왼쪽 위에서 6 씩 들어가 앉는다. */
function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="relative block flex-none"
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: ICON_BG }}
    >
      {children}
    </span>
  );
}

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
  // 지금 보는 곳 — "계약처 번호-장소 번호". 처음 값은 Figma 화면 그대로다.
  const [picked, setPicked] = useState("1-0");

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
        className={`absolute left-0 right-[var(--sheet-right,0px)] mx-auto w-full max-w-[480px] flex flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${
          open ? "pointer-events-auto" : ""
        }`}
        style={{
          bottom: 0,
          // 높이 상한은 화면 세로의 80% — 넘치면 아래 목록만 구른다(사용자 지정
          // 2026-12-31: "바텀시트 사이즈는 화면 세로폭의 80%야 넘어가면 스크롤처리야").
          // 홈 인디케이터 자리(bottomInset)는 여기 시트가 아니라 **목록 스크롤 안쪽**에
          // 준다. 시트에 주면 구르는 목록이 그 흰 띠 위에서 잘린다("하단에 그 여백이
          // 또 가려졌네?") — 화면의 세로 목록과 같은 규칙이다(AGENTS.md).
          maxHeight: BOTTOM_SHEET.maxHeight,
          paddingRight: SHEET_INSET,
          borderTopLeftRadius: `${BOTTOM_SHEET.radiusTop}px`,
          borderTopRightRadius: `${BOTTOM_SHEET.radiusTop}px`,
          transform: open ? "translateY(0%)" : "translateY(100%)",
          // 닫혔을 땐 그림자를 끈다: 시트 윗변이 화면 하단에 걸쳐 shadow-2xl 이
          // 화면 안쪽 하단 가장자리로 새어 올라오는 걸 막는다.
          boxShadow: open ? undefined : "none",
        }}
      >
        {/* 머리 — 위아래 24, 높이 72. */}
        <div
          className="flex flex-none items-center justify-between"
          style={{ padding: "24px 20px" }}
        >
          <h2
            className="text-[20px] font-bold"
            style={{ lineHeight: "24px", color: TITLE }}
          >
            서비스 장소
          </h2>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="flex h-6 w-6 flex-none items-center justify-center"
          >
            <img src={`${BASE}/close.svg`} alt="" width={24} height={24} />
          </button>
        </div>

        {/* 목록 — 길어지면 여기만 구른다. 아래 여백 32 에 홈 인디케이터 자리를 더해
            끝까지 내리면 '기기 등록' 밑으로 그만큼 빈다. 스크롤바는 감춘다(앱의 다른
            목록과 같은 규칙). */}
        <div
          className="flex min-h-0 flex-col overflow-y-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ padding: `16px 20px calc(32px + ${bottomInset})` }}
        >
          {GROUPS.map((g, gi) => (
            <section
              key={g.name}
              className="flex flex-none flex-col"
              style={{ marginTop: gi === 0 ? 0 : 36 }}
            >
              <h3
                className="truncate text-[20px] font-bold"
                style={{ lineHeight: "20px", color: TITLE }}
              >
                {g.name}
              </h3>
              <div
                className="flex flex-col"
                style={{ marginTop: 24, gap: 32 }}
              >
                {g.places.map((p, pi) => {
                  const key = `${gi}-${pi}`;
                  const on = picked === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      aria-disabled={p.locked || undefined}
                      onClick={() => {
                        if (p.locked) return;
                        setPicked(key);
                        onClose();
                      }}
                      className="flex flex-none items-center text-left"
                      style={{ height: 40, gap: 12 }}
                    >
                      <Badge>
                        <img
                          src={`${BASE}/place/${p.icon}.svg`}
                          alt=""
                          className="absolute max-w-none"
                          style={{ left: 6, top: 6 }}
                        />
                      </Badge>
                      <span
                        className="flex min-w-0 flex-1 flex-col"
                        style={{ gap: 8 }}
                      >
                        <span
                          className="truncate text-[16px] font-bold"
                          style={{ lineHeight: "16px", color: TITLE }}
                        >
                          {p.name}
                        </span>
                        <span
                          className="truncate text-[14px] font-normal"
                          style={{ lineHeight: "14px", color: SUB }}
                        >
                          {p.kind}
                        </span>
                      </span>
                      {p.locked ? (
                        <img
                          src={`${BASE}/place/lock.svg`}
                          alt="잠김"
                          width={24}
                          height={24}
                          className="flex-none"
                        />
                      ) : on ? (
                        <img
                          src={`${BASE}/check.svg`}
                          alt="선택됨"
                          width={24}
                          height={24}
                          className="flex-none"
                        />
                      ) : null}
                    </button>
                  );
                })}
                {g.add && (
                  <button
                    type="button"
                    className="flex flex-none items-center text-left"
                    style={{ height: 40, gap: 12 }}
                  >
                    <Badge>
                      <img
                        src={`${BASE}/place/plus.svg`}
                        alt=""
                        width={24}
                        height={24}
                        className="absolute max-w-none"
                        style={{ left: 8, top: 8 }}
                      />
                    </Badge>
                    <span
                      className="text-[16px] font-medium"
                      style={{ lineHeight: "16px", color: SUB }}
                    >
                      기기 등록
                    </span>
                  </button>
                )}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

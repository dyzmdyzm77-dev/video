"use client";

import { useEffect, useState } from "react";
import { readCompareSize } from "./compareSize";
import { DEVICES, type RailKind } from "./devicePresets";
import { useDeviceScope, type DeviceScope } from "./deviceScope";
import { LANDSCAPE_EVENT } from "./deviceRotate";
import { SIDE_RAIL_BOTTOM, SIDE_RAIL_W } from "./layoutRules";
import { readDeviceWide } from "./useDeviceWidth";

// ============================================================================
// iPhone Duo 의 옆 레일 — 시계·와이파이와 탭바가 오른쪽에 세로로 선다
// ============================================================================
// Duo 는 화면이 넓고 낮아서 iOS 가 상태바·탭바를 위아래가 아니라 오른쪽 옆으로
// 옮긴다(애플 HIG "Designing for iPhone Duo" › Vertical controls). 접힘은 어느
// 방향이든, 펼침은 가로일 때만이고 펼침을 세로로 들면 보통 아이폰처럼 위아래다.
//
// 치수는 접힘 실기기 스크린샷(사용자 제공 2026-12-30, 466×678)에서 쟀다: 레일 폭
// 84, 시계 중심 y 92.5, 와이파이 고리 중심 y 130, 알약 폭 48 · 바닥에서 34. 레일은
// 색이 없다 — 화면 배경이 그대로 이어지고 그 위에 요소만 떠 있다.
//
// 레일은 콘텐츠 컬럼 '안'에 absolute 로 뜨고 컬럼이 오른쪽을 84 비운다. 밖에 형제로
// 세우면 시트·딤이 레일을 못 덮는다(실기기에선 화면 전체를 덮는다).
// ============================================================================

export type SideRailState = {
  /** 이 기기가 Duo 인가 — 안드로이드 하단 버튼을 안 그린다. */
  duo: boolean;
  /** 지금 레일이 서는가. */
  rail: boolean;
  /** 카메라 구멍이 어디에 걸리나: 레일 안(접힘 세로) / 콘텐츠 왼쪽 위(접힘 가로). */
  camera: "rail" | "content" | null;
};

const NONE: SideRailState = { duo: false, rail: false, camera: null };

function readRailKind(scope: DeviceScope): RailKind | null {
  const ds = document.documentElement.dataset;
  if (scope && ds.compare === "true") {
    const i = readCompareSize(scope);
    if (i >= 0) return DEVICES[i].rail ?? null;
  }
  return (ds.rail as RailKind) || null;
}

export function readSideRail(scope: DeviceScope = 0): SideRailState {
  if (typeof window === "undefined") return NONE;
  // 데스크톱 목업에서만이다. 실제 Duo 로 열면 레일은 iOS 가 직접 세운다.
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    return NONE;
  }
  const kind = readRailKind(scope);
  if (!kind) return NONE;
  const wide = readDeviceWide(scope);
  return {
    duo: true,
    rail: kind === "always" || wide,
    camera: kind === "always" ? (wide ? "content" : "rail") : null,
  };
}

/** SSR·첫 렌더는 '레일 없음'으로 맞춰 하이드레이션 불일치를 막는다. */
export function useSideRail(): SideRailState {
  const scope = useDeviceScope();
  const [state, setState] = useState<SideRailState>(NONE);
  useEffect(() => {
    const read = () => {
      const next = readSideRail(scope);
      setState((p) =>
        p.duo === next.duo && p.rail === next.rail && p.camera === next.camera
          ? p
          : next,
      );
    };
    read();
    const evts = ["devicechange", "deviceresize", "resize", LANDSCAPE_EVENT];
    evts.forEach((e) => window.addEventListener(e, read));
    return () => evts.forEach((e) => window.removeEventListener(e, read));
  }, [scope]);
  return state;
}

/** 콘텐츠 컬럼에 줄 여백 — 오른쪽은 레일, 위는 접힘 가로에서 구멍이 콘텐츠에 걸릴 때. */
export function sideRailPadding(s: SideRailState): React.CSSProperties {
  if (!s.rail) return {};
  return {
    paddingRight: `${SIDE_RAIL_W}px`,
    paddingTop: s.camera === "content" ? "44px" : undefined,
  };
}

export type RailTab = {
  iconSrc: string;
  label: string;
  active?: boolean;
  onClick?: () => void;
};

export default function SideRail({
  state,
  showStatus,
  tabs,
}: {
  state: SideRailState;
  /** 시계·와이파이를 그릴지(가짜 시스템 바 토글을 따른다). 탭은 늘 있다. */
  showStatus: boolean;
  tabs: RailTab[];
}) {
  // 구멍이 레일에 없으면 그 자리만큼(50) 시계가 올라간다 — 애플이 잡아 두는 상태
  // 영역 높이가 구멍 포함 170, 없을 때 120 이다.
  const top = state.camera === "rail" ? 82 : 32;
  return (
    <div
      className="absolute inset-y-0 right-0"
      style={{ width: `${SIDE_RAIL_W}px` }}
    >
      {showStatus && (
        <div
          className="absolute inset-x-0 flex flex-col items-center text-[#111111]"
          style={{ top: `${top}px` }}
        >
          <span className="text-[17px] font-semibold leading-[21px]">5:14</span>
          {/* 고리 = 배터리, 가운데 = 와이파이, 아래 점 네 개 = 통신 감도. */}
          <svg
            viewBox="-21 -21 42 42"
            width="42"
            height="42"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            style={{ marginTop: "6px" }}
            aria-hidden
          >
            <path d="M-16.45 9.5A19 19 0 1 1 16.45 9.5" strokeWidth="3" />
            <path d="M-7 -1.6A9.8 9.8 0 0 1 7 -1.6" strokeWidth="2.4" />
            <path d="M-3.7 1.9A5.2 5.2 0 0 1 3.7 1.9" strokeWidth="2.4" />
            <g fill="currentColor" stroke="none">
              <circle cx="0" cy="5.4" r="1.8" />
              <circle cx="-9.6" cy="16.4" r="1.9" />
              <circle cx="-3.4" cy="18.9" r="1.9" />
              <circle cx="3.4" cy="18.9" r="1.9" />
              <circle cx="9.6" cy="16.4" r="1.9" />
            </g>
          </svg>
        </div>
      )}
      {/* 세로 탭바 — 옆으로 서면 글자 없이 아이콘만 남는다(HIG). */}
      <nav
        className="absolute left-1/2 -translate-x-1/2 rounded-full bg-white"
        style={{
          bottom: `${SIDE_RAIL_BOTTOM}px`,
          width: "48px",
          boxShadow: "0 0 0 1px rgba(0,0,0,0.08), 0 4px 14px rgba(0,0,0,0.08)",
        }}
      >
        <ul className="flex flex-col">
          {tabs.map((t) => (
            <li key={t.label}>
              <button
                type="button"
                aria-label={t.label}
                aria-current={t.active ? "page" : undefined}
                onClick={t.onClick}
                className="flex h-[48px] w-[48px] items-center justify-center rounded-full"
                style={{ boxShadow: t.active ? "inset 0 0 0 3px #fff" : undefined, backgroundColor: t.active ? "#EEF1F5" : undefined }}
              >
                <span
                  aria-hidden
                  className="block h-[30px] w-[30px]"
                  style={{
                    backgroundColor: t.active ? "#1D6CEB" : "#7F7F7F",
                    WebkitMask: `url(${t.iconSrc}) center / contain no-repeat`,
                    mask: `url(${t.iconSrc}) center / contain no-repeat`,
                  }}
                />
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

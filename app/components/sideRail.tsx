"use client";

import { useEffect, useRef, useState } from "react";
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
// 84, 시계 중심 y 92.5, 와이파이 고리 중심 y 130. 탭 알약은 HIG 그림을 466 폭으로
// 환산했다: 폭 49 · 탭 간격 53 · 바닥에서 24. 전부 카메라 구멍과 같은 세로선(오른쪽
// 끝에서 47.7)에 선다 — 레일 한가운데(42)가 아니다.
//
// 레일은 콘텐츠 컬럼 '밖'의 흰 칸이다(사용자 지정 2026-12-30: "오른쪽 영역은 흰색으로
// 두고, 원래 여백대로 해"). 컬럼이 그만큼 좁아지고 레일은 프레임 직속 형제로 선다.
// 예전엔 컬럼 안에 띄우고 오른쪽을 비웠는데, 홈의 회색 배경이 레일까지 이어지고
// 시트·딤이 레일을 덮어 시트 안 여백이 레일 쪽으로 밀렸다.
// ============================================================================

export type SideRailState = {
  /** 이 기기가 Duo 인가 — 안드로이드 하단 버튼을 안 그린다. */
  duo: boolean;
  /** 지금 레일이 서는가. */
  rail: boolean;
  /** 카메라 구멍이 어디에 걸리나: 레일 안(접힘 세로) / 콘텐츠 왼쪽 위(접힘 가로). */
  camera: "rail" | "content" | null;
  /** 레일 폭(px). 목업은 SIDE_RAIL_W, 실기기 홈화면 앱은 iOS 가 비워 둔 폭. */
  width: number;
  /** 세로가 짧아(접힘 가로) 탭을 촘촘히 세우는가. */
  compact: boolean;
  /** 실기기에서 iOS 가 비워 둔 띠 자리에 세우는가. */
  strip: boolean;
  /** 화면 오른쪽 끝에서 알약 중심선까지. */
  axis: number;
  /** 실제 Duo 인가 — 시계·와이파이는 iOS 가 그리므로 안 그린다. */
  real: boolean;
};

/** 화면 오른쪽 끝에서 카메라 구멍·시계·알약의 중심선까지. */
const AXIS_RIGHT = 47.7;
const PILL_W = 49;
/** 띠가 웹 바깥일 때 알약 좌우에 두는 틈. */
const OUTSIDE_GAP = 6;

const NONE: SideRailState = {
  duo: false,
  rail: false,
  camera: null,
  width: SIDE_RAIL_W,
  compact: false,
  strip: false,
  axis: AXIS_RIGHT,
  real: false,
};

// ── 실제 Duo 판정(사용자 지정 2026-12-30: "너가 판정해서 띄워주면 되는거 아니야?") ──
// 웹은 iOS 가 비운 오른쪽 띠(상태바·다이내믹 아일랜드 자리, 84)에 못 그린다. 홈 화면
// 앱(viewport-fit=cover + black-translucent)이어도 웹뷰가 띠 '옆'에 놓여, 창 폭이
// 접힘 382 · 펼침 가로 867 로 들어오고 env(right) 는 0 이다. 띠는 iOS 가 페이지
// 배경색으로 칠한다.
//   근거 — 사용자 실기기(홈 화면 앱, 2026-12-30): 레일 조건을 '폭 951' 로 좁히자 탭이
//   하단으로 내려갔다(= 폭이 951 이 아니다). 그 전엔 띠 옆에 84 칸이 또 생겨 보였다
//   ("원래 그 듀오 여백부분에 없고 따로 옆에 공간을 내서 추가됬어"). Safari 27.1 보도도
//   같다. 애플 문서(HIG · Safari 27/27.1 릴리스 노트)엔 웹에서 띠를 쓰는 방법이 없다.
// 그래서 실기기는 목업(띠 안에 탭)과 똑같이 못 만든다. 경우별로:
//   · 띠가 웹 바깥 + 가로로 넓다(펼침 가로 867 · 접힘 가로) — 웹 오른쪽 끝, 띠에 바짝
//     붙여 알약 폭만큼만(61) 비워 세운다. 84 를 다 비우면 띠와 합쳐 여백이 두 배다.
//   · 띠가 웹 바깥 + 세로로 길다(접힘 382 · 펼침 세로) — 옆에 칸을 낼 폭이 없어 하단 탭.
//   · env(right) 가 띠 폭으로 들어온다 — iOS 가 웹을 띠 밑까지 깔아 주는 경우(지금은
//     없다, 나중 버전 대비). 띠 안에 세운다. 목업과 같아진다.
//   · 창이 화면 전체(951 · 접힘 466 · 접힘 가로 678)로 들어오는데 env 가 0 이다 —
//     전체화면이다(DuoFullscreen 이 늘 켠다). 띠가 없으니 오른쪽 84 를 우리가 비워
//     목업처럼 세운다. 시계·와이파이는 안 그린다.
// 화면 크기는 펼쳐도 466 으로 남는다는 보고가 있어, 접힘/펼침은 창 크기로 가른다.
const near = (v: number, t: number) => Math.abs(v - t) <= 8;

// 한 번 Duo 로 판정되면 이 기기에선 계속 Duo 다. 화면 크기 보고가 자세(접힘·펼침)에
// 따라 달라질 수 있어, 그때마다 다시 판정하면 어떤 자세에선 Duo 가 아닌 걸로 떨어진다.
const DUO_KEY = "s1-real-duo";

export function isRealDuo(): boolean {
  const ua = navigator.userAgent;
  const ios =
    /iphone/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (!ios) return false;
  try {
    if (window.localStorage.getItem(DUO_KEY) === "1") return true;
  } catch {}
  const a = Math.min(window.screen.width, window.screen.height);
  const b = Math.max(window.screen.width, window.screen.height);
  const duo = (near(a, 466) && near(b, 678)) || (near(a, 669) && near(b, 951));
  if (duo) {
    try {
      window.localStorage.setItem(DUO_KEY, "1");
    } catch {}
  }
  return duo;
}

function readInsetRight(): number {
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;top:0;left:0;height:0;width:env(safe-area-inset-right,0px);pointer-events:none;";
  document.body.appendChild(probe);
  const w = probe.getBoundingClientRect().width;
  probe.remove();
  return w;
}

function readRealRail(): SideRailState {
  if (!isRealDuo()) return NONE;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const base = { ...NONE, duo: true, real: true, compact: h < 500 };
  const inset = readInsetRight();
  if (inset >= 60) return { ...base, rail: true, strip: true, width: inset };
  // 가로인가 — 창 크기와 미디어쿼리 둘 중 하나라도 가로면 가로다. 홈 화면 앱은 뜬 직후
  // 창 크기가 잠깐 세로 값으로 들어올 수 있다.
  const wide = w > h || window.matchMedia("(orientation: landscape)").matches;
  // 창이 화면 전체로 들어왔다(전체화면 — DuoFullscreen). iOS 가 뗀 띠가 없으니 목업처럼
  // 오른쪽 84 를 우리가 비워 탭을 세운다. 접힘은 늘, 펼침은 가로일 때만이다.
  // 화면 크기 보고는 펼쳐도 466×678 이라 못 쓰고, 알려진 폭으로 가른다.
  const foldTall = near(w, 466) && h > w;
  const foldWide = near(w, 678) && w > h && h < 560;
  if ((wide && near(w, 951)) || foldTall || foldWide) {
    return { ...base, rail: true, camera: foldTall ? "rail" : foldWide ? "content" : null };
  }
  if (wide) {
    return {
      ...base,
      rail: true,
      width: PILL_W + OUTSIDE_GAP * 2,
      axis: PILL_W / 2 + OUTSIDE_GAP,
    };
  }
  return base;
}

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
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    return readRealRail();
  }
  const kind = readRailKind(scope);
  if (!kind) return NONE;
  const wide = readDeviceWide(scope);
  return {
    ...NONE,
    duo: true,
    compact: kind === "always" && wide,
    rail: kind === "always" || wide,
    camera: kind === "always" ? (wide ? "content" : "rail") : null,
  };
}

// 첫 하이드레이션이 끝났는가 — 그 뒤에 새로 뜨는 화면(홈↔영상)은 처음부터 제값으로
// 그린다. 매번 '레일 없음'에서 시작하면 탭을 옮길 때마다 하단 탭이 한 번 번쩍인다.
let hydrated = false;

/** SSR·첫 렌더는 '레일 없음'으로 맞춰 하이드레이션 불일치를 막는다. */
export function useSideRail(): SideRailState {
  const scope = useDeviceScope();
  const [state, setState] = useState<SideRailState>(() =>
    hydrated ? readSideRail(scope) : NONE,
  );
  useEffect(() => {
    hydrated = true;
    const read = () => {
      const next = readSideRail(scope);
      setState((p) =>
        (Object.keys(next) as (keyof SideRailState)[]).every((k) => p[k] === next[k])
          ? p
          : next,
      );
    };
    read();
    const evts = ["devicechange", "deviceresize", "resize", LANDSCAPE_EVENT];
    // 접고 펼칠 때 안전 영역 값이 resize 보다 늦게 바뀔 수 있어 한 번 더 잰다.
    let late = 0;
    const readTwice = () => {
      read();
      window.clearTimeout(late);
      late = window.setTimeout(read, 350);
    };
    evts.forEach((e) => window.addEventListener(e, readTwice));
    return () => {
      window.clearTimeout(late);
      evts.forEach((e) => window.removeEventListener(e, readTwice));
    };
  }, [scope]);
  return state;
}

/** 콘텐츠 컬럼에 줄 값 — 레일만큼 좁혀 왼쪽에 붙인다. 위는 접힘 가로에서 구멍이
 *  콘텐츠에 걸릴 때만 비운다. */
export function sideRailColumn(s: SideRailState): React.CSSProperties {
  if (!s.rail) return {};
  return {
    alignSelf: "flex-start",
    width: `calc(100% - ${s.width}px)`,
    paddingTop: s.camera === "content" ? "44px" : undefined,
  };
}

/** 프레임(.app-safe-frame)에 줄 값 — 실제 Duo 는 바닥 안전 영역을 프레임이 아니라
 *  컬럼 안(탭바·레일 화면 바닥)에서 비운다. 프레임이 비우면 시트의 딤이 거기서 끊겨
 *  아래에 흰 띠가 남는다(사용자 지정 2026-12-30: "딤은 왜 하단 여백은 안해?").
 *  띠에 세울 땐 오른쪽도 걷어야 레일이 안 잘린다. */
export function sideRailFrame(s: SideRailState): React.CSSProperties | undefined {
  if (!s.real) return undefined;
  return s.strip ? { paddingBottom: 0, paddingRight: 0 } : { paddingBottom: 0 };
}

/** 하단 탭바로 나오는 Duo(사파리 접힘 · 펼침 세로)에서 탭바 아래에 둘 홈 인디케이터
 *  자리. 컬럼 안에 있어야 딤이 덮는다. 다른 기기는 0 — 프레임이 알아서 비운다. */
export function duoTabBottom(s: SideRailState, systemBar: boolean): string {
  if (!s.duo || s.rail) return "0px";
  if (s.real) return "env(safe-area-inset-bottom, 0px)";
  return systemBar ? `${SIDE_RAIL_BOTTOM}px` : "0px";
}

/** 맨 위 헤더(장소명 · 홍길동) 위 여백. 목업은 가짜 시스템 바를 켜면 16 인데, 실기기는
 *  가짜 바가 없어 0 이 돼 Duo 에서 화면이 통째로 16 올라붙었다(사용자 지정 2026-12-30:
 *  "프로토타입에 보여지는 간격이랑 기기에서 보여지는거랑 달라"). Duo 는 늘 16 을 둔다 —
 *  상태바가 위에 오는 펼침 세로처럼 iOS 가 이미 비운 자리가 있으면 그만큼 뺀다. */
export function headerTopGap(
  s: SideRailState,
  chromeVisible: boolean,
): string {
  if (s.rail || s.real) return "max(0px, 16px - env(safe-area-inset-top, 0px))";
  return chromeVisible ? "16px" : "0px";
}

export type RailTab = {
  iconSrc: string;
  label: string;
  active?: boolean;
  onClick?: () => void;
};

// ── 탭 알약의 움직임 ────────────────────────────────────────────────────────
// iOS 의 유리 탭바처럼 움직인다(사용자 지정 2026-12-30: "실제 IOS처럼 자연스럽지
// 않네? 인터렉션 이런게"): 누르면 선택 표시가 알약 밖까지 부풀며 손가락 밑으로 오고,
// 누른 채 끌면 따라오고, 놓으면 가장 가까운 탭에 탄력 있게 붙는다.
const LENS_W = 43;
const LENS_H = 56;
/** 알약 끝에서 첫 탭 중심까지. */
const END = 31;
/** 탭 간격 — 접힘 가로는 세로가 짧아 iOS 가 촘촘히 세운다. */
const PITCH = 53;
const PITCH_COMPACT = 47.5;
const PILL_BOTTOM = 24;

/** 감쇠 스프링을 CSS linear() 로 — 살짝 넘쳤다 돌아온다. */
const SPRING = (() => {
  // 0.62(8% 넘침)는 많이 튕겨 0.72(4%)로 줄였다(사용자 지정 2026-12-30).
  const zeta = 0.72;
  const w = 13;
  const wd = w * Math.sqrt(1 - zeta * zeta);
  const pts = Array.from({ length: 31 }, (_, i) => {
    const t = i / 30;
    if (i === 30) return "1";
    const x =
      1 -
      Math.exp(-zeta * w * t) *
        (Math.cos(wd * t) + ((zeta * w) / wd) * Math.sin(wd * t));
    return x.toFixed(4);
  });
  return `linear(${pts.join(",")})`;
})();

// 홈↔영상은 화면이 통째로 갈려 레일도 새로 뜬다. 놓은 자리를 남겨 새 레일이 거기서
// 이어 움직이게 한다 — 안 그러면 선택 표시가 순간이동한다.
let handoff: { scope: DeviceScope; y: number; at: number } | null = null;

function RailTabs({
  tabs,
  compact,
  axis,
}: {
  tabs: RailTab[];
  compact: boolean;
  axis: number;
}) {
  const scope = useDeviceScope();
  const ref = useRef<HTMLUListElement>(null);
  const pitch = compact ? PITCH_COMPACT : PITCH;
  const center = (i: number) => END + i * pitch;
  const height = END * 2 + pitch * (tabs.length - 1);
  const active = Math.max(0, tabs.findIndex((t) => t.active));

  // 누르고 있는 동안의 손가락 y(알약 안 좌표). null = 안 누름.
  const [touchY, setTouchY] = useState<number | null>(() =>
    handoff && handoff.scope === scope && Date.now() - handoff.at < 3000
      ? handoff.y
      : null,
  );
  // 이어받은 자리에서 한 번 그린 뒤 놓는다 — 그래야 전환이 거기서 출발한다.
  useEffect(() => {
    handoff = null;
    let b = 0;
    const a = requestAnimationFrame(() => {
      b = requestAnimationFrame(() => setTouchY(null));
    });
    return () => {
      cancelAnimationFrame(a);
      cancelAnimationFrame(b);
    };
  }, []);

  const pressed = touchY !== null;
  const lo = center(0);
  const hi = center(tabs.length - 1);
  // 양 끝을 넘으면 고무줄처럼 조금만 따라간다.
  const lensY =
    touchY === null
      ? center(active)
      : touchY < lo
        ? lo - Math.min(8, (lo - touchY) * 0.2)
        : touchY > hi
          ? hi + Math.min(8, (touchY - hi) * 0.2)
          : touchY;
  const nearest = (y: number) =>
    Math.min(tabs.length - 1, Math.max(0, Math.round((y - END) / pitch)));
  const lit = pressed ? nearest(lensY) : active;

  // 목업은 축소돼 그려지므로(--device-scale) 화면 좌표를 알약 좌표로 되돌린다.
  const localY = (e: React.PointerEvent) => {
    const el = ref.current!;
    const box = el.getBoundingClientRect();
    return ((e.clientY - box.top) / box.height) * el.offsetHeight;
  };
  const release = (e: React.PointerEvent) => {
    if (!pressed) return;
    const i = nearest(localY(e));
    const go = i !== active ? tabs[i].onClick : undefined;
    setTouchY(null);
    if (!go) return; // 아직 화면이 없는 탭은 원래 자리로 돌아간다.
    handoff = { scope, y: center(i), at: Date.now() };
    go();
  };

  return (
    <nav
      className="absolute"
      style={{
        right: `${axis - PILL_W / 2}px`,
        bottom: `${PILL_BOTTOM}px`,
        width: `${PILL_W}px`,
        height: `${height}px`,
      }}
    >
      <div
        className="absolute inset-0 rounded-full motion-reduce:!transition-none"
        style={{
          scale: pressed ? "1.05 1.025" : "1",
          transition: `scale 450ms ${SPRING}`,
          backgroundColor: "rgba(255,255,255,0.72)",
          backdropFilter: "blur(18px) saturate(180%)",
          WebkitBackdropFilter: "blur(18px) saturate(180%)",
          boxShadow:
            "0 0 0 0.5px rgba(0,0,0,0.14), inset 0 0 0 1px rgba(255,255,255,0.8), 0 6px 20px rgba(0,0,0,0.09)",
        }}
      />
      {/* 선택 표시 — 평소엔 옅은 회색 판, 누르면 떠오른 유리 방울. */}
      <span
        aria-hidden
        data-rail-lens
        className="absolute left-1/2 top-0 rounded-full motion-reduce:!transition-none"
        style={{
          width: `${LENS_W}px`,
          height: `${LENS_H}px`,
          marginLeft: `${-LENS_W / 2}px`,
          marginTop: `${-LENS_H / 2}px`,
          translate: `0 ${lensY}px`,
          scale: pressed ? "1.34 1.2" : "1",
          backgroundColor: pressed
            ? "rgba(255,255,255,0.55)"
            : "rgba(0,0,0,0.065)",
          boxShadow: pressed
            ? "0 0 0 0.5px rgba(0,0,0,0.1), inset 0 1px 2px rgba(255,255,255,0.95), inset 0 -2px 5px rgba(0,0,0,0.07), 0 6px 16px rgba(0,0,0,0.14)"
            : "0 0 0 0.5px rgba(0,0,0,0), inset 0 1px 2px rgba(255,255,255,0), inset 0 -2px 5px rgba(0,0,0,0), 0 6px 16px rgba(0,0,0,0)",
          transition: `translate ${pressed ? "160ms cubic-bezier(0.2,0.8,0.3,1)" : `620ms ${SPRING}`}, scale ${pressed ? "380ms" : "560ms"} ${SPRING}, background-color 220ms ease, box-shadow 220ms ease`,
        }}
      />
      <ul
        ref={ref}
        className="absolute inset-0 cursor-pointer select-none"
        style={{ touchAction: "none", WebkitTapHighlightColor: "transparent" }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setTouchY(localY(e));
        }}
        onPointerMove={(e) => {
          if (pressed) setTouchY(localY(e));
        }}
        onPointerUp={release}
        onPointerCancel={() => setTouchY(null)}
      >
        {tabs.map((t, i) => (
          <li
            key={t.label}
            className="absolute inset-x-0"
            style={{ top: `${center(i) - pitch / 2}px`, height: `${pitch}px` }}
          >
            {/* 손가락은 위 ul 이 받는다. 버튼은 키보드·보조기기용이다. */}
            <button
              type="button"
              aria-label={t.label}
              aria-current={t.active ? "page" : undefined}
              onClick={t.onClick}
              className="pointer-events-none flex h-full w-full items-center justify-center rounded-full"
            >
              <span
                aria-hidden
                className="block h-[29px] w-[29px] motion-reduce:!transition-none"
                style={{
                  scale: pressed && lit === i ? "1.16" : "1",
                  transition: `scale 380ms ${SPRING}, background-color 160ms ease`,
                  backgroundColor: lit === i ? "#1D6CEB" : "#111111",
                  WebkitMask: `url(${t.iconSrc}) center / contain no-repeat`,
                  mask: `url(${t.iconSrc}) center / contain no-repeat`,
                }}
              />
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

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
      className="absolute inset-y-0 bg-white"
      style={{
        width: `${state.width}px`,
        // 프레임 직속이라 프레임의 안전 영역 여백을 안 탄다. 띠에 세울 땐(strip) 끝까지.
        right: state.strip ? 0 : "env(safe-area-inset-right, 0px)",
      }}
    >
      {showStatus && (
        <div
          className="absolute flex w-[60px] flex-col items-center text-[#111111]"
          style={{ top: `${top}px`, right: `${AXIS_RIGHT - 30}px` }}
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
      <RailTabs tabs={tabs} compact={state.compact} axis={state.axis} />
    </div>
  );
}

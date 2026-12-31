"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { readCompareSize } from "./compareSize";
import { DEVICES, type RailKind } from "./devicePresets";
import { useDeviceScope, type DeviceScope } from "./deviceScope";
import { LANDSCAPE_EVENT, setBarDimmed } from "./deviceRotate";
import { isRealDuo, near } from "./realDuo";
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
  /** 레일 배치는 쓰되 탭은 안 그리는가(실제 Duo — 띠에 가려진 셈 친다). */
  hidden: boolean;
  /** 바텀시트가 레일까지 화면 폭을 다 채우는가(접힘 세로). SheetLayer 가 본다. */
  fullSheet: boolean;
  /** 실제 Duo 인가 — 시계·와이파이는 iOS 가 그리므로 안 그린다. */
  real: boolean;
};

/** 화면 오른쪽 끝에서 카메라 구멍·시계·알약의 중심선까지. */
const AXIS_RIGHT = 47.7;
const PILL_W = 49;

const NONE: SideRailState = {
  duo: false,
  rail: false,
  camera: null,
  width: SIDE_RAIL_W,
  compact: false,
  strip: false,
  hidden: false,
  fullSheet: false,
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
//   · 띠가 웹 바깥이다(접힘 382 · 펼침 가로 867 · 접힘 가로) — **탭을 안 그린다.**
//     목업에선 탭이 띠 안에 서는데 실기기에선 그 자리를 iOS 상태바가 차지하니, 탭이
//     상태바에 가려진 셈 친다(사용자 지정 2026-12-31: "그 하단 탭 영역을 없애줘. 그
//     실제 기기에서만. 어떻게 보면 가려지는거지? 그 상태바에"). 띠 옆에 칸을 따로
//     내거나(61) 하단 탭으로 두던 건 목업과 간격이 달라져 뺐다. 홈↔영상 이동은 탭
//     말고 화면 안 진입점으로만 된다.
//   · 펼침 세로 — 띠가 없다. 하단 탭 그대로.
//   · env(right) 가 띠 폭으로 들어온다 — iOS 가 웹을 띠 밑까지 깔아 주는 경우(지금은
//     없다, 나중 버전 대비). 띠 안에 세운다. 목업과 같아진다.
//   · 폭 951 이 다 들어오는데 env 가 0 이다 — 오른쪽 84 를 우리가 비운다(에뮬레이터).
// 전체화면 API 로 띠를 걷는 길도 없다 — 이 기기엔 requestFullscreen 이 없다(실기기
// 계기판 2026-12-31: fsApi=undefined).
// 화면 크기는 펼쳐도 466 으로 남는다는 보고가 있어, 접힘/펼침은 창 크기로 가른다.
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
  if (inset >= 60)
    return { ...base, rail: true, strip: true, width: inset, fullSheet: w < 600 && h > w };
  // 가로인가 — 창 크기와 미디어쿼리 둘 중 하나라도 가로면 가로다. 홈 화면 앱은 뜬 직후
  // 창 크기가 잠깐 세로 값으로 들어올 수 있다.
  const wide = w > h || window.matchMedia("(orientation: landscape)").matches;
  if (wide && near(w, 951)) return { ...base, rail: true };
  // 띠가 웹 바깥이다(실기기의 실제 경우). 탭을 안 그린다 — 폭 0 짜리 레일로 둬서
  // 콘텐츠가 목업의 콘텐츠 컬럼(382 · 867)과 똑같이 앉게 한다. 펼침 세로만 하단 탭.
  const unfoldedPortrait = !wide && w > 600;
  if (!unfoldedPortrait) return { ...base, rail: true, width: 0, hidden: true };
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
    fullSheet: kind === "always" && !wide,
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
    // 컨테이너 쿼리 단위(cqw)의 기준을 프레임이 아니라 이 컬럼으로 옮긴다. 안 그러면
    // 단일 영상의 '16:9 높이'(56.25cqw)가 레일까지 낀 프레임 폭으로 계산돼, 접힘 목업
    // (466)에서 영상이 382×262 로 16:9 보다 길어졌다 — 실기기(프레임 382)는 215 다.
    container: "app-frame / inline-size",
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

/** 바텀시트를 담는 층. 보통은 있던 자리(콘텐츠 컬럼 안)에 그대로 그리고, 레일이 화면
 *  안에 서는 Duo 에선 프레임 전체로 옮겨 딤이 레일(시계·탭)까지 덮게 한다(사용자 지정
 *  2026-12-31: "그쪽도 딤처리 되면 좋겠는데"). 시트 폭은 자세마다 다르다:
 *   · 접힘 세로 — 레일까지 화면 폭을 다 채운다("접혔을때, 바텀시트 그냥 다 채워줘").
 *     다만 채우는 건 **시트 바탕뿐**이고, 안의 콘텐츠(제목 · X · 목록 · 버튼)는 레일을
 *     뺀 폭에 맞춘다(사용자 지정 2026-12-31: "안에 콘텐츠는 상태바 영역 제외한
 *     사이즈로 맞추라고"). 시트마다 오른쪽 안여백에 SHEET_INSET 을 더한다.
 *   · 그 밖 — 최대 480 이라 원래대로 콘텐츠 컬럼 가운데에 둔다(--sheet-right).
 *  실기기의 띠는 웹 바깥이라 시트가 못 덮는다(웹 폭 382 는 원래 다 채운다). 딤은 띠
 *  배경색으로 흉내 낸다(setBarDimmed). */
export function SheetLayer({
  open,
  children,
}: {
  /** 안의 시트 중 하나라도 떠 있는가. */
  open: boolean;
  children: React.ReactNode;
}) {
  const s = useSideRail();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const frame = s.rail && s.width > 0 ? anchor?.closest(".app-safe-frame") : null;
  const dimStrip = open && s.real && s.hidden;
  useEffect(() => {
    if (!dimStrip) return;
    setBarDimmed(true);
    return () => setBarDimmed(false);
  }, [dimStrip]);
  return (
    <>
      <span ref={setAnchor} hidden />
      {frame
        ? createPortal(
            <div
              className="pointer-events-none absolute inset-0 z-50 overflow-hidden"
              style={
                {
                  "--sheet-right": s.fullSheet ? "0px" : `${s.width}px`,
                  "--sheet-inset": s.fullSheet ? `${s.width}px` : "0px",
                } as React.CSSProperties
              }
            >
              {children}
            </div>,
            frame,
          )
        : children}
    </>
  );
}

/** 시트 바탕이 레일까지 덮을 때 콘텐츠가 비켜 설 오른쪽 폭 — 시트 패널의 오른쪽
 *  안여백에 더한다. SheetLayer 가 값을 준다(레일을 안 덮으면 0). */
export const SHEET_INSET = "var(--sheet-inset, 0px)";

/** 하단 탭바로 나오는 Duo(사파리 접힘 · 펼침 세로)에서 탭바 아래에 둘 홈 인디케이터
 *  자리. 컬럼 안에 있어야 딤이 덮는다. 다른 기기는 0 — 프레임이 알아서 비운다. */
export function duoTabBottom(s: SideRailState, systemBar: boolean): string {
  if (!s.duo || s.rail) return "0px";
  if (s.real) return "env(safe-area-inset-bottom, 0px)";
  return systemBar ? `${SIDE_RAIL_BOTTOM}px` : "0px";
}

/** 바텀시트 바닥에 더 비울 홈 인디케이터 자리 — 시트마다 원래 아래 여백에 더한다
 *  (사용자 지정 2026-12-31: "IOS는 하단 영역 더 있지않나? 인디케이터바?"). Duo 는
 *  시트가 화면 맨 바닥까지 내려가 버튼이 인디케이터에 붙었다. 일반 아이폰은 프레임이
 *  이미 비우고(.app-safe-frame), 안드로이드는 시스템 버튼 위에서 끝나므로 0 이다. */
export function useSheetBottomInset(): string {
  const s = useSideRail();
  return s.rail ? `${SIDE_RAIL_BOTTOM}px` : duoTabBottom(s, true);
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
// 선택 표시는 정원이 아니라 세로로 긴 알약이다. 애플 제품 이미지(product-viewer 의
// 접힘 정면 — Apple Music 탭바, 화면 466pt = 722px)에서 쟀다: 표시 43.4 × 58,
// 알약 폭 48.4, 알약 끝에서 첫 탭 중심 31, 바닥에서 23.7, 오른쪽 끝에서 중심선 47.7
// (사용자 지적 2026-12-31: "선택된 게 정비율 원이 아니네?" → "실제 데이터 봐봐").
// 높이만 56 → 58 로 맞췄고 나머지는 이미 같았다.
// → 그래도 정원으로 바꿨다(사용자 지정 2026-12-31: "왜 선택된 게 아직 정비율 원이
// 아니야? 아직 타원인데"). 실물은 알약이지만 사용자 눈에 타원으로 읽혀 폭에 맞춘다.
const LENS_W = 43;
const LENS_H = 43;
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

function RailTabs({ tabs, compact }: { tabs: RailTab[]; compact: boolean }) {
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
        right: `${AXIS_RIGHT - PILL_W / 2}px`,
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
  // 실제 Duo 는 탭을 안 그린다 — 띠에 가려진 셈 친다(readRealRail 주석).
  if (state.hidden) return null;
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
      <RailTabs tabs={tabs} compact={state.compact} />
    </div>
  );
}

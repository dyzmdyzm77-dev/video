"use client";

import type { FoldBody } from "./devicePresets";

// ============================================================================
// 접는 기기의 접힘 ↔ 펼침 전환 — iPhone Duo · Z Fold 8 (데스크톱 미리보기 전용)
// ============================================================================
// Duo 를 보고 만든 것을 Z Fold 8 도 같이 쓴다(사용자 요청 2026-12-31: "Z Fold 8 도
// Duo 처럼"). 둘 다 바깥 화면에서 힌지가 왼쪽이고 덮개가 왼쪽으로 넘어가 펴지므로
// 움직임은 똑같고, **몸체 두께와 아이폰에만 있는 것(안테나 띠·홈 인디케이터)만**
// 기기별로 다르다 — 아래 BODIES. 옆면 금속·조명·흐림은 같다.
// 해상도에서 Duo 접힘 ↔ 펼침을 오갈 때, 실제 Duo 가 펼쳐질 때 나오는 iOS 전환을
// 흉내 낸다(사용자 요청 2026-12-31: "실제 듀오 인터렉션이 있을껄??"). 실기기에서는
// iOS 가 직접 그리므로 여기는 목업에서만 돈다.
//
// 실물의 원리는 '화면 바꿔치기'가 아니다. 그림은 평평한 판에 멈춰 있고 그 앞에서
// 서리 낀 유리(도는 반쪽)가 움직인다. 그래서
//   · 그림은 같이 기울지 않는다 — 도는 반쪽은 그림을 들여다보는 창일 뿐이다.
//   · 힌지 쪽은 또렷하고, 바깥 끝으로 갈수록 흐려지고 어두워진다.
//   · 바깥 화면은 반쯤 열렸을 때 가장 흐리고, 안쪽 화면은 60% 열릴 때까지 끝이
//     다 흐리다가 다 펼쳐지는 순간에 맞는다.
// 값은 애플 제품 페이지(apple.com/kr/iphone-duo 의 "아래를 드래그해서 열고 닫아보기")가
// 쓰는 셰이더에서 그대로 옮겼다(사용자 지정 2026-12-31: "똑같이"). 아래 blurNeed ·
// blurLight · 밝기 식이 그 셰이더의 식이다.
//
// 만드는 법: 바뀌기 전·후 화면을 복제해 두고, 반쪽 유리의 투영 모양을 매 프레임
// 계산한다. 몸체·검정 면·어둠은 캔버스에 칠하고, 화면(복제본)은 반듯한 둥근 네모
// 창으로 자른다 — **매 프레임 바뀌는 건 캔버스 그림과 창의 자리·transform 뿐**이다
// (clip-path · mask-image 를 매 프레임 갈면 주변이 검게 깜빡인다 — 아래 Pane 주석).
// 진짜 화면은 그동안 숨겨 뒀다가 끝나면 편다.
// ============================================================================

/** 힌지 스프링 — 애플 제품 페이지의 열고 닫기와 같다(0.7초 · 튕김 없음). */
const SPRING_W = (2 * Math.PI) / 0.7;
const TURN_MS = 900;
/** 다 돌고 나서 진짜 화면으로 겹쳐 녹이는 시간. */
const HANDOFF_MS = 160;
/** 흐림을 나눠 그릴 겹(앱 px) — 반경을 매 프레임 바꾸면 느려서, 고정된 겹을 섞는다. */
const BLUR_STEPS = [3, 9, 27, 81];
/** 흐림이 시작되는 반경. 애플 셰이더의 밉 단계 L 이 대략 0.5 × 2^L px 이다. */
const BLUR_BASE = 0.5;
/** 가장 어두운 곳의 밝기(애플 셰이더의 minShading). */
const MIN_LIGHT = 0.1;
/**
 * 시점 거리 — 반쪽 폭의 배수. 작을수록 원근이 세다.
 * 6 이었는데 12 로 물렸다(사용자 지적 2026-12-31: "옆의 띠가 목업 속도랑 좀 다른가 봐,
 * 넘어갈 때 잠깐 두껍게 튀어나오게 보인다"). 덮개가 모로 설 때 그 끝이 눈에 가장
 * 가까워 1/(1 − 1/EYE) 배로 커지는데, 6 이면 1.2 배라 금속 옆면이 몸체 위아래로
 * 9% 씩 삐져나오고 끝이 몸체보다 빨리 쓸려 갔다. 12 면 1.09 배 — 절반 아래다.
 * 그래도 남았다(같은 날 다시: "듀오 옆에 띠 같은 게 두껍게 보이는데, 넘어갈 때").
 * 한 프레임씩 찍어 재 보니 덮개가 모로 설 때 금속 옆면이 몸체 윤곽 위아래로 20px
 * 씩 솟아 있었다(몸체 세로 720px 기준). 48 이면 1.02 배 — 7px 안쪽이라 윤곽 안에
 * 머문다. 정면에서 보는 목업이라 원근이 세면 옆면만 따로 노는 것처럼 보인다.
 */
const EYE = 48;
/**
 * 옆면을 그리는 두께의 배율. 제 두께(반쪽 5.5mm)대로 그리면 덮개가 모로 서는 순간
 * 옆면이 34px 띠로 서서, 평소 4px 인 테에 비해 갑자기 두꺼워 보인다(위와 같은 지적).
 * 실물은 비스듬히 보니 그 두께가 자연스럽지만 여긴 정면이라 그대로 드러난다.
 * 기기 크기는 건드리지 않는다 — 전환 중 옆면에만 쓴다.
 */
const THICK_DRAW = 0.6;
/**
 * 폴리시드 티타늄의 반사 — 면이 시선에서 돌아선 각(도)별 밝기(0~1).
 *
 * 애플 제품 렌더(apple.com/kr/iphone-duo 의 product-viewer 이미지)에서 테를 가로질러 잰
 * 값이다(사용자 지적 2026-12-31: "빛 방향이 맞나 … 그냥 한 줄 그은 거 같은데"). 밝은
 * 줄 하나가 아니라 **어두운 띠 – 밝은 실선 – 은은한 면 – 어두운 윤곽** 순서다. 정면을
 * 보는 면은 카메라 쪽 어둠을 비추고, 20° 쯤 돌아선 면이 조명을 받아 가장 밝고, 45° 를
 * 넘으면 주변 어둠을 비춘다. 면이 도는 대로 이 무늬가 옆면 위를 흘러간다.
 */
const METAL: [number, number][] = [
  [0, 0.2], [8, 0.3], [16, 0.58], [21, 1], [27, 0.89], [33, 0.83], [40, 0.79],
  [47, 0.42], [55, 0.23], [65, 0.16], [90, 0.11],
];
const METAL_DARK = [22, 20, 10];
const METAL_LIGHT = [255, 253, 248];
/** 기기별 몸체 — 전환에서 보이는 옆면의 두께와 재질. */
type Body = {
  /** 반쪽 하나의 두께(mm). */
  thickMm: number;
  /** 면이 시선에서 돌아선 각(도)별 밝기(0~1)와, 그 0 · 1 의 색. */
  metal: [number, number][];
  dark: number[];
  light: number[];
  /** 위를 본 면이 조명을 받아 가는 밝기와 그 몫, 아래를 본 면에 남는 밝기. */
  topLevel: number;
  topMix: number;
  bottomKeep: number;
  /** 안테나 띠를 그리는가. */
  antenna: boolean;
  /** 도는 동안 화면이 흐려지는가 — 애플 제품 페이지의 연출이다. 지금은 둘 다 켠다
   *  (Z Fold 8 은 한때 껐다가 사용자 지정 2026-12-31 로 다시 켰다). */
  blur: boolean;
  /** 전환 직후 iOS 홈 인디케이터를 잠깐 띄우는가(아래 flashHomeIndicator). */
  homeIndicator: boolean;
};
const BODIES: Record<FoldBody, Body> = {
  // 애플이 공개한 3D 모델에서 바깥 화면 면과 힌지 축 사이가 5.5mm 다.
  // 안테나 띠(옆면 위아래의 무광 띠 둘)는 뺐다(사용자 지정 2026-12-31: "듀오 목업
  // 옆면에 나오는 띠 없애줘, 너무 어색해 … 위아래로 두 개 있네"). 실물엔 있지만
  // 넘어가는 잠깐 동안 금속 위에 토막 둘이 떠 보인다.
  duo: {
    thickMm: 5.5, metal: METAL, dark: METAL_DARK, light: METAL_LIGHT,
    topLevel: 0.97, topMix: 0.9, bottomKeep: 0.4, antenna: false, blur: true,
    homeIndicator: true,
  },
  // Z Fold 8 — 접으면 9.7mm 라 반쪽이 4.85(삼성 사양, 펼침은 4.5). **두께만 제 값이고
  // 옆면의 금속·조명·흐림은 Duo 와 똑같다**(사용자 지정 2026-12-31: "ZFold8 도 그냥
  // 이펙트 넣어주고, 그 두께에 빛 이런 거 듀오랑 동일하게"). 처음엔 무광 알루미늄에
  // 흐림 없이 뒀다가 되돌렸다. 목업 테도 같은 금속이다(globals.css —
  // 지금은 모든 기기가 그렇다) — 전환의 옆면과 색이 어긋나면 처음·끝이 튄다.
  // 안테나 띠와 홈 인디케이터는 아이폰 것이라 안 그린다.
  zfold8: {
    thickMm: 4.85, metal: METAL, dark: METAL_DARK, light: METAL_LIGHT,
    topLevel: 0.97, topMix: 0.9, bottomKeep: 0.4, antenna: false, blur: true,
    homeIndicator: false,
  },
};
/** 지금 도는 전환의 몸체. 전환은 한 번에 하나뿐이다(playFold 가 앞의 것을 끝낸다). */
let body = BODIES.duo;
function metalAt(deg: number): number {
  const a = Math.min(90, Math.abs(deg));
  const table = body.metal;
  let i = 1;
  while (i < table.length - 1 && table[i][0] < a) i++;
  const [a0, v0] = table[i - 1];
  const [a1, v1] = table[i];
  return lerp(v0, v1, (a - a0) / (a1 - a0));
}
const metalRgb = (v: number) =>
  `rgb(${body.dark.map((c, k) => Math.round(lerp(c, body.light[k], clamp01(v)))).join(",")})`;
/** 옆면이 얼마나 볼록한가 — 평평한 가운데에서도 법선이 ±이만큼(도) 돈다. */
const WALL_BULGE = 22;
/** 옆면이 앞·뒤 면과 만나는 둥근 모서리의 깊이 — 두께의 배수. 면 쪽으로 파고드는
 *  폭은 테 두께(4px)라, 앞에서 보면 이 둥근 모서리가 곧 화면 둘레의 금속 테다. */
const WALL_ROUND = 0.3;
/** 안테나 띠(무광) 색. */
const ANTENNA = "rgb(176,172,161)";

type Pose = {
  /** 앱 화면 크기(앱 px)와 배율. */
  w: number;
  h: number;
  k: number;
  /** 베젤 두께·라운드(화면에 그려진 px). */
  m: number;
  rOuter: number;
  rHinge: number;
  rScreen: number;
  rScreenHinge: number;
  /** 반쪽 하나의 두께(화면에 그려진 px). */
  thick: number;
  /** 몸체 자리(페이지 px). */
  left: number;
  bottom: number;
  bw: number;
  bh: number;
};

type Pt = [number, number];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 시안 화면(비교 자리의 화면은 뺀다). */
const liveFrame = () =>
  Array.from(document.querySelectorAll<HTMLElement>(".app-safe-frame")).find(
    (el) => !el.closest(".asis-frame") && !el.closest("[data-duo-fold]"),
  );

/**
 * 전환을 보여줄 기기 하나 — 시안이거나 비교하기의 왼쪽 자리다(사용자 지적 2026-12-31:
 * "비교하기 할 때 왜 하나만 접히고 펼쳐지는 애니메이션이 들어가? 나머지는 안 되네").
 * 예전엔 시안에만 걸려 있었다. 그리는 법은 같고 다른 건 넷뿐이다: 화면 요소가 어디
 * 있나 · 크기 변수를 어디서 읽나 · 진짜 목업을 어떻게 숨기나 · 복제본을 무엇으로 감싸나.
 */
type Target = {
  key: string;
  /** 지금 화면 — 복제하고 자리를 재는 요소. */
  screen: () => HTMLElement | null | undefined;
  /** --device-w 같은 크기 변수를 가진 요소. */
  vars: () => Element | null | undefined;
  /** 이 기기의 1dp 가 몇 mm 인가. */
  mmPerDp: () => number;
  /** 도는 동안 진짜 화면·목업을 숨긴다 / 되돌린다. */
  hide: (on: boolean) => void;
  /** 복제본을 감쌀 껍데기 — 비교 자리의 화면은 .asis-frame 안에 있어야 제 모양이다. */
  host?: () => HTMLElement | null;
  /** 끝난 뒤 홈 인디케이터를 띄울 자리인가(시안만). */
  indicator: boolean;
};
const rootVar = (n: string) =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)) || 0;
const MAIN: Target = {
  key: "main",
  screen: () => liveFrame(),
  vars: () => document.documentElement,
  mmPerDp: () => rootVar("--device-mm-per-dp"),
  hide: (on) => {
    const root = document.documentElement;
    if (on) root.dataset.folding = "true";
    else delete root.dataset.folding;
  },
  indicator: true,
};
/** 비교 자리의 목업(복제본을 감싼 껍데기는 뺀다). */
const slotFrame = (n: number) =>
  document.querySelector<HTMLElement>(
    n === 1
      ? ".asis-frame:not(.asis-frame--2, .asis-frame--3, [data-fold-clone])"
      : `.asis-frame--${n}:not([data-fold-clone])`,
  );
/** 껍데기에 굳혀 둘 변수 — 자리 크기는 문서 루트에서 내려오므로 apply 뒤엔 바뀐다. */
const HOST_VARS = [
  "--device-w", "--device-h", "--device-margin", "--device-radius",
  "--device-radius-hinge", "--screen-radius", "--screen-radius-hinge",
];
const slotTarget = (n: number): Target => ({
  key: `slot${n}`,
  screen: () => slotFrame(n)?.querySelector<HTMLElement>(":scope > .asis-screen"),
  vars: () => slotFrame(n),
  // 자리에 해상도를 못 박았으면 그 기기 값, 아니면 시안과 같은 기기다.
  mmPerDp: () => rootVar(`--slot${n}-mmdp`) || rootVar("--device-mm-per-dp"),
  hide: (on) => {
    const el = slotFrame(n);
    if (!el) return;
    if (on) el.dataset.folding = "true";
    else delete el.dataset.folding;
  },
  host: () => {
    const el = slotFrame(n);
    if (!el) return null;
    const host = document.createElement("div");
    host.className = el.className;
    host.dataset.foldClone = "";
    if (el.dataset.punch) host.dataset.punch = el.dataset.punch;
    // 목업 노릇(자리·배율·베젤·그림자)은 전부 지우고 문맥만 남긴다.
    host.style.cssText =
      "position:absolute;inset:0;transform:none;translate:none;padding:0;background:none;box-shadow:none;border-radius:0;transition:none;z-index:auto;display:block";
    const cs = getComputedStyle(el);
    for (const name of HOST_VARS) {
      const v = cs.getPropertyValue(name);
      if (v) host.style.setProperty(name, v);
    }
    return host;
  },
  indicator: false,
});
/** 전환을 보여줄 곳 — 시안("main")이나 비교 자리 번호. */
export type FoldWho = "main" | 1 | 2 | 3;

function readPose(frame: HTMLElement, target: Target): Pose {
  const cs = getComputedStyle(target.vars() ?? document.documentElement);
  const v = (n: string) => parseFloat(cs.getPropertyValue(n)) || 0;
  const w = v("--device-w");
  const h = v("--device-h");
  const r = frame.getBoundingClientRect();
  const k = r.width / w;
  const m = v("--device-margin") * k;
  return {
    w,
    h,
    k,
    m,
    rOuter: v("--device-radius") * k,
    rHinge: v("--device-radius-hinge") * k,
    rScreen: v("--screen-radius") * k,
    rScreenHinge: v("--screen-radius-hinge") * k,
    thick: ((body.thickMm * THICK_DRAW) / (target.mmPerDp() || 0.165)) * k,
    left: r.left - m,
    bottom: r.bottom + m,
    bw: r.width + m * 2,
    bh: r.height + m * 2,
  };
}

/** 지금 화면의 복제본을 만드는 함수. 문서 루트의 값이 바뀌어도 모양이 안 변하게
 *  변수와, 루트 속성(data-punch)을 보는 상태바·카메라 구멍을 굳혀 둔다. */
type Make = (() => HTMLElement) & {
  /** 복제본 안의 캔버스 순번 ↔ 진짜 화면에서 계속 재생 중인 영상. */
  live: [number, HTMLVideoElement][];
};
function snapshot(frame: HTMLElement, target: Target): Make {
  const root = document.documentElement;
  const inner = frame.cloneNode(true) as HTMLElement;
  inner.dataset.foldClone = "";
  for (const name of Array.from(root.style))
    if (name.startsWith("--"))
      inner.style.setProperty(name, root.style.getPropertyValue(name));
  // 비교 자리는 껍데기로 한 번 감싼다 — 아래에서 복제본을 찾을 땐 그 안쪽을 본다.
  const host = target.host?.() ?? null;
  if (host) {
    // 위에서 옮긴 루트 변수엔 시안의 크기(--device-w …)도 들어 있다 — 이 자리 값으로 덮는다.
    for (const name of HOST_VARS) {
      const v = host.style.getPropertyValue(name);
      if (v) inner.style.setProperty(name, v);
    }
    host.appendChild(inner);
  }
  const master = host ?? inner;
  const from = frame.querySelectorAll<HTMLElement>("*");
  const to = inner.querySelectorAll<HTMLElement>("*");
  const scrolled: [number, number, number][] = [];
  const stills: HTMLCanvasElement[] = [];
  const videos: [HTMLCanvasElement, HTMLVideoElement][] = [];
  from.forEach((el, i) => {
    if (el.scrollTop || el.scrollLeft)
      scrolled.push([i, el.scrollTop, el.scrollLeft]);
    const freeze = el.classList.contains("status-bar")
      ? ["margin-bottom", "padding-left", "padding-right"]
      : el.classList.contains("punch-hole")
        ? ["left", "right", "top", "bottom", "width", "height", "transform", "opacity"]
        : null;
    if (freeze) {
      const cs = getComputedStyle(el);
      for (const p of freeze) to[i].style.setProperty(p, cs.getPropertyValue(p));
    }
    if (el instanceof HTMLImageElement) (to[i] as HTMLImageElement).decoding = "sync";
    // 캔버스 그림은 복제되지 않고, 영상은 복제하면 처음부터 다시 불러온다 —
    // 지금 장면을 캔버스에 옮겨 둔다.
    const live = el as HTMLElement as HTMLCanvasElement | HTMLVideoElement;
    const w = live instanceof HTMLVideoElement ? live.videoWidth : live.width;
    const h = live instanceof HTMLVideoElement ? live.videoHeight : live.height;
    if (
      (live instanceof HTMLCanvasElement || live instanceof HTMLVideoElement) &&
      w && h
    ) {
      try {
        const still = document.createElement("canvas");
        still.width = w;
        still.height = h;
        still.getContext("2d")?.drawImage(live, 0, 0, w, h);
        still.className = live.className;
        still.style.cssText = to[i].style.cssText;
        to[i].replaceWith(still);
        stills.push(still);
        if (live instanceof HTMLVideoElement) videos.push([still, live]);
      } catch {}
    }
  });
  const make = (() => {
    const copy = master.cloneNode(true) as HTMLElement;
    if (stills.length) {
      const all = master.querySelectorAll("canvas");
      copy.querySelectorAll("canvas").forEach((cv, i) => {
        if (stills.includes(all[i])) cv.getContext("2d")?.drawImage(all[i], 0, 0);
      });
    }
    if (scrolled.length) {
      // 스크롤 위치는 복제되지 않는다. 문서에 붙은 뒤라야 먹는다.
      const els = (
        host ? (copy.firstElementChild as HTMLElement) : copy
      ).querySelectorAll<HTMLElement>("*");
      queueMicrotask(() => {
        for (const [i, top, left] of scrolled) {
          els[i].scrollTop = top;
          els[i].scrollLeft = left;
        }
      });
    }
    return copy;
  }) as Make;
  const order = Array.from(master.querySelectorAll("canvas"));
  make.live = videos.map(([cv, video]) => [order.indexOf(cv), video]);
  return make;
}

const div = (parent: HTMLElement, css: string) => {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;${css}`;
  parent.appendChild(el);
  return el;
};

/** 반쪽 판의 둥근 네모(u = 힌지에서 바깥으로, v = 위아래) 둘레 점. */
function panel(
  u0: number, u1: number, hh: number, rFree: number, rHinge: number, N = 12,
): Pt[] {
  const pts: Pt[] = [];
  const corner = (cu: number, cv: number, r: number, from: number) => {
    for (let i = 0; i <= N; i++) {
      const a = from + (i / N) * (Math.PI / 2);
      pts.push([cu + r * Math.cos(a), cv + r * Math.sin(a)]);
    }
  };
  corner(u1 - rFree, -hh + rFree, rFree, -Math.PI / 2);
  corner(u1 - rFree, hh - rFree, rFree, 0);
  corner(u0 + rHinge, hh - rHinge, rHinge, Math.PI / 2);
  corner(u0 + rHinge, -hh + rHinge, rHinge, Math.PI);
  return pts;
}

/** 둘레 점마다의 바깥 법선(면 안에서). 볼록한 둘레라 이웃 두 점의 방향에 수직이다. */
function normals(pts: Pt[]): Pt[] {
  const n = pts.length;
  return pts.map((_, i) => {
    let a = pts[(i + n - 1) % n];
    let b = pts[(i + 1) % n];
    // 모서리 끝과 다음 모서리 시작이 겹치는 자리 — 한 칸 더 벌려 본다.
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) {
      a = pts[(i + n - 2) % n];
      b = pts[(i + 2) % n];
    }
    const du = b[0] - a[0];
    const dv = b[1] - a[1];
    const l = Math.hypot(du, dv) || 1;
    return [dv / l, -du / l];
  });
}

/** 흐림 반경 r 이 되려면 흐림 세기(0~1)가 얼마여야 하나 — 애플 셰이더의 역산.
 *  세기 x 일 때 밉 단계가 8 × √(x / 0.75) 다. */
const blurNeed = (r: number) => {
  const level = Math.log2(Math.max(r, BLUR_BASE) / BLUR_BASE) / 8;
  return 0.75 * level * level;
};
/** 흐림 세기가 셀 때 같이 어두워지는 몫(흐림을 두 번 거치므로 제곱). */
const blurLight = (x: number) => {
  if (!body.blur) return 1;
  const l = lerp(0.25, 1, smooth(1.3, 0.9, Math.sqrt(x / 0.75)));
  return l * l;
};

/**
 * 복제 화면 한 장(또렷한 장 + 흐린 겹)을 담는 창.
 *
 * 매 프레임 바뀌는 건 **창의 자리·크기와 transform · opacity 뿐**이고, 다시 그려야 하는
 * 그림(clip-path · mask-image)은 없다(사용자 지적 2026-12-31: "주변이 검정색으로 막
 * 깜빡깜빡거려" — 그 자름을 매 프레임 새로 그리다가 한 박자 늦으면 자르기 전 모습이
 * 그대로 비쳤다).
 *  - 창: **기울지 않은** 둥근 네모(overflow)다. 그림이 평평하니 창도 반듯하면 된다 —
 *    기울어진 둘레 안에 드는 가장 큰 네모를 playDuoFold 의 windowOf 가 구한다.
 *    (한때 창을 판과 똑같이 기울이고 안에서 되돌렸는데, 그러면 그림이 기울임을 두 번
 *    거쳐 다시 찍혀 끝에서 부들부들 떨렸다 — 사용자 지적 2026-12-31.)
 *  - 흐린 겹: 그라데이션은 처음 한 번만 그려 두고, 가로로 늘이는 것으로 폭을 바꾼다
 *    (흐림 세기는 기준선에서 잰 거리에 비례하므로, 겹마다의 경계가 기준선을 중심으로
 *    한꺼번에 늘었다 준다). 안의 그림은 거꾸로 줄여 제 크기를 지킨다.
 */
class Pane {
  private readonly clip: HTMLElement;
  private readonly sheets: HTMLElement[] = [];
  private readonly wraps: HTMLElement[] = [];
  private readonly counters: HTMLElement[] = [];
  /** 겹 i 가 시작하는 흐림 세기(0 번은 또렷한 장). */
  private readonly needs: number[];
  /** 기준선에서 화면 끝까지(앱 px). */
  private readonly span: number;
  private feeds: [HTMLCanvasElement, HTMLVideoElement][] = [];
  /**
   * 또렷한 장의 영상을 진짜 화면의 지금 장면으로 다시 그린다. 복제본은 찍은 순간에
   * 멈춰 있어서, 그대로 두면 전환이 끝나 진짜 화면으로 바뀔 때 영상이 다른 장면으로
   * 튄다(사용자 지적 2026-12-31: "접었다 펼쳤다 할 때 화면들이 깜빡깜빡"). 흐린 겹은
   * 어차피 뭉개져 있어 그대로 둔다.
   */
  refresh() {
    if (this.clip.style.visibility !== "visible") return;
    for (const [cv, video] of this.feeds) {
      if (!video.isConnected || video.readyState < 2) continue;
      try {
        cv.getContext("2d")?.drawImage(video, 0, 0, cv.width, cv.height);
      } catch {}
    }
  }
  /**
   * @param anchor 흐림이 시작하는 기준선 — 기준 변에서 잰 거리(앱 px)
   * @param unit 흐림 세기 1 이 되는 거리의 **가장 짧은 값**(앱 px). 이때가 늘임 1 배다
   * @param fromRight 기준 변이 오른쪽 끝인가
   */
  constructor(
    stage: HTMLElement,
    make: Make,
    pose: Pose,
    steps: number[],
    anchor: number,
    private readonly unit: number,
    fromRight: boolean,
  ) {
    this.clip = div(stage, "left:0;top:0;overflow:hidden;transform-origin:0 0;visibility:hidden");
    this.needs = [0, ...steps.map(blurNeed)];
    this.span = pose.w - anchor;
    const size = `top:0;width:${pose.w}px;height:${pose.h}px`;
    const edge = fromRight ? "100% 0" : "0 0";
    [0, ...steps].forEach((r, i) => {
      // 흐린 겹은 가로로 수십 배까지 늘어난다 — 장 크기에서 잘라 둬야 그래픽 카드가
      // 화면 밖까지 그릴 자리를 잡지 않는다.
      // 또렷한 장에는 will-change 를 안 건다 — 걸면 브라우저가 그림을 제 크기가 아닌
      // 크기로 한 번만 그려 두고 줄여 써서, 가만히 있을 때 진짜 화면보다 무르다. 끝
      // 구간에선 자리·크기가 멈춰 있어(playDuoFold 의 g) 다시 그릴 일도 없다.
      const sheet = div(
        this.clip,
        `left:0;${size};transform-origin:0 0;transform:scale(${pose.k})${r ? ";will-change:transform;overflow:hidden" : ""}`,
      );
      this.sheets.push(sheet);
      const copy = make();
      if (!r) {
        sheet.appendChild(copy);
        const cvs = copy.querySelectorAll("canvas");
        this.feeds = make.live.map(([k, video]) => [cvs[k], video]);
        return;
      }
      const from = this.needs[i - 1] * unit;
      const to = Math.max(this.needs[i] * unit, from + 0.1);
      const mask = `linear-gradient(${fromRight ? "to left" : "to right"},transparent ${from.toFixed(2)}px,#000 ${to.toFixed(2)}px)`;
      const wrap = div(
        sheet,
        `top:0;height:100%;left:${fromRight ? 0 : anchor}px;width:${this.span}px;transform-origin:${edge};will-change:transform,opacity;-webkit-mask-image:${mask};mask-image:${mask}`,
      );
      const counter = div(wrap, `inset:0;transform-origin:${edge}`);
      // 흐린 결과를 한 번만 그려 두고 겹으로 쓰게 한다(will-change).
      const holder = div(
        counter,
        `left:${fromRight ? 0 : -anchor}px;${size};filter:blur(${r}px);will-change:transform`,
      );
      holder.appendChild(copy);
      this.wraps.push(wrap);
      this.counters.push(counter);
    });
  }
  /**
   * @param win 창 — [x, y, 폭, 높이, 왼쪽 모서리, 오른쪽 모서리](무대 px)
   * @param x,y,scale 그림 자리(무대 px) · 앱 px → 무대 px
   * @param q 흐림 세기 1 이 되는 거리(앱 px) — 길수록 덜 흐리다
   */
  draw(win: number[], x: number, y: number, scale: number, q: number) {
    const [wx, wy, w, h, rl, rr] = win;
    const c = this.clip.style;
    c.visibility = "visible";
    c.transform = `translate(${wx}px,${wy}px)`;
    c.width = `${w}px`;
    c.height = `${h}px`;
    c.borderRadius = `${rl}px ${rr}px ${rr}px ${rl}px`;
    const stretch = q / this.unit;
    // 첫 겹은 기준선에서 바로 시작해 끝없이 넓어진다 — 화면이 통째로 비탈 안에 들어온
    // 뒤로는 더 늘이지 않고 그만큼 옅게만 한다(같은 결과다).
    const cap = this.span / (this.needs[1] * this.unit);
    this.sheets.forEach((el, i) => {
      el.style.transform = `translate(${x - wx}px,${y - wy}px) scale(${scale})`;
      if (!i) return;
      const wrap = this.wraps[i - 1].style;
      const k = Math.min(stretch, cap);
      const alpha = i === 1 ? k / stretch : 1;
      // 이 겹이 시작하는 자리가 화면 밖이거나 거의 안 보이면 뺀다.
      // ("visible" 로 두면 창을 숨겨도 이 겹만 남는다 — 비워서 창을 따르게 한다.)
      if (this.needs[i - 1] * q >= this.span || alpha < 0.004) {
        wrap.visibility = "hidden";
        return;
      }
      wrap.visibility = "";
      wrap.opacity = alpha.toFixed(4);
      wrap.transform = `scaleX(${k})`;
      this.counters[i - 1].style.transform = `scaleX(${1 / k})`;
    });
  }
  hide() {
    this.clip.style.visibility = "hidden";
  }
}

/** [무대 x, 밝기] 점들을 어둠 그라데이션으로(캔버스). */
const tone = (g: CanvasRenderingContext2D, pts: [number, number][]) => {
  const s = pts.slice().sort((a, b) => a[0] - b[0]);
  const x0 = s[0][0];
  const x1 = s[s.length - 1][0];
  const ink = (l: number) => `rgba(0,0,0,${clamp01(1 - l).toFixed(3)})`;
  if (x1 - x0 < 0.01) return ink(s[0][1]);
  const grad = g.createLinearGradient(x0, 0, x1, 0);
  for (const [px, l] of s) grad.addColorStop(clamp01((px - x0) / (x1 - x0)), ink(l));
  return grad;
};

/** 지금 도는 전환을 끝내는 함수 — 기기(시안 · 자리)마다 하나씩. */
const running = new Map<string, () => void>();

/** 홈 인디케이터가 떠 있는 시간(사용자 지정 2026-12-31: "3초 정도"). */
const INDICATOR_MS = 3000;
let clearIndicator: (() => void) | null = null;
/**
 * iOS 홈 인디케이터를 화면 바닥에 잠깐 띄운다 — Duo 를 접거나 편 직후(사용자 요청
 * 2026-12-31: "접히고 펼쳤을 때, 직후에 인디케이터 바 3초 정도 띄워줄래?"). 평소
 * 목업은 그 자리(SIDE_RAIL_BOTTOM 34)를 비워만 둔다.
 * 화면(.app-safe-frame) 안에 넣어 배율·모서리 자름을 그대로 따르게 한다. 가운데는
 * 레일까지 포함한 화면 전체 폭이다(iOS 는 화면 바닥 한가운데에 그린다). 크기는 아이폰
 * 값(세로 139×5 · 가로 208×5, 바닥에서 8)을 썼다 — Duo 값은 공개된 게 없다.
 */
function flashHomeIndicator(frame: HTMLElement) {
  clearIndicator?.();
  const wide = frame.offsetWidth > frame.offsetHeight;
  const w = wide ? 208 : 139;
  const bar = document.createElement("div");
  bar.dataset.homeIndicator = "";
  bar.setAttribute("aria-hidden", "true");
  bar.style.cssText = `position:absolute;left:50%;bottom:8px;width:${w}px;height:5px;margin-left:${-w / 2}px;border-radius:3px;background:#000;opacity:0;transition:opacity .25s ease;pointer-events:none;z-index:100`;
  frame.appendChild(bar);
  const show = requestAnimationFrame(() => (bar.style.opacity = "1"));
  const out = window.setTimeout(() => (bar.style.opacity = "0"), INDICATOR_MS);
  const gone = window.setTimeout(() => clear(), INDICATOR_MS + 300);
  // 그사이 다른 기기로 바꾸면 바로 지운다.
  const clear = () => {
    cancelAnimationFrame(show);
    clearTimeout(out);
    clearTimeout(gone);
    window.removeEventListener("devicechange", clear);
    bar.remove();
    if (clearIndicator === clear) clearIndicator = null;
  };
  window.addEventListener("devicechange", clear);
  clearIndicator = clear;
}

/**
 * 돌고 있는 접고 펴는 연출을 그 자리에서 끝낸다. **접는 전환이 아닌 방식으로 기기
 * 크기를 바꾸기 직전에** 부른다(다른 기기 고르기 · 직접 입력).
 *
 * 연출이 도는 동안 진짜 화면은 숨어 있고 크기 전환도 꺼져 있다. 그 사이에 다른
 * 기기를 고르면 진짜 화면이 숨은 채 한 번에 새 크기가 되고, 연출이 끝나며 무대가
 * 그 위에서 녹아 없어졌다 — 크기가 이어서 변하지 않고 디졸브로 보였다(사용자 지적
 * 2026-12-31: "크기가 슥슥 바뀌어야 하는데 어떨 때는 그냥 디졸브 … 빠르게 바꾸면").
 * 먼저 연출을 끝내 진짜 화면을 드러내면, 이어지는 크기 변화가 평소처럼 0.22s 로 흐른다.
 */
export function stopFolds() {
  for (const stop of Array.from(running.values())) stop();
}

/**
 * apply 로 기기 크기를 바꾸면서 접고 펴는 전환을 보여준다. 보여줄 형편이 아니면
 * (가로로 돌린 상태 · 동작 줄이기 설정 · 화면 없음) 그냥 apply 만 한다.
 * @param kind 어느 기기의 몸체로 그리나(BODIES)
 */
export function playFold(
  unfolding: boolean,
  apply: () => void,
  kind: FoldBody = "duo",
  who: FoldWho[] = ["main"],
) {
  const root = document.documentElement;
  if (
    document.hidden ||
    root.dataset.rotate === "true" ||
    root.dataset.landscape === "true" ||
    root.dataset.asisOnly === "true" ||
    !window.matchMedia("(hover: hover) and (pointer: fine)").matches ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    apply();
    return;
  }
  // 전부 '바뀌기 전' 모습을 세워 둔 다음에 크기를 한 번 바꾸고, 같이 돌린다.
  const runs = who.map((w) => stageFold(unfolding, kind, w === "main" ? MAIN : slotTarget(w)));
  apply();
  for (const go of runs) go?.();
}

/** 기기 하나의 전환을 준비한다. 돌려주는 함수를 크기를 바꾼 뒤에 부르면 돈다. */
function stageFold(unfolding: boolean, kind: FoldBody, target: Target): (() => void) | null {
  running.get(target.key)?.();
  if (target.indicator) clearIndicator?.();
  const mine = BODIES[kind];
  body = mine;
  const frame = target.screen();
  if (!frame) return null;

  const before = readPose(frame, target);
  const beforeMake = snapshot(frame, target);
  const stage = document.createElement("div");
  stage.dataset.duoFold = "";
  stage.setAttribute("aria-hidden", "true");
  stage.inert = true;
  // 좌측 패널·칩 줄(z 10~16)보다는 아래, 목업보다는 위.
  stage.style.cssText = "position:fixed;z-index:5;pointer-events:none;overflow:hidden";
  document.body.appendChild(stage);

  /**
   * 무대는 화면 전체가 아니라 **목업이 움직이는 자리만큼만** 잡는다(사용자 지적
   * 2026-12-31: "옆에 탭이랑 주변들 다 검정색 뭔가가 막 깜빡깜빡거려"). 검정 면·어둠
   * 막을 화면 전체 크기로 깔고 clip-path 로 잘라 썼더니, 그래픽 카드가 매 프레임
   * 바뀌는 자름을 한 박자 놓칠 때 검정이 화면 전체에 비쳤다. 무대를 네모로 가두면
   * (overflow — 자름이 아니라 단순 네모라 놓치지 않는다) 밖으로는 아무것도 못 나가고,
   * 층도 그만큼 작아져 그릴 양이 준다. 안의 좌표는 전부 무대 기준이다(local).
   */
  let ox = 0;
  let oy = 0;
  let sw = 0;
  let sh = 0;
  const canvases: HTMLCanvasElement[] = [];
  const place = (poses: Pose[]) => {
    // 덮개가 설 때 원근으로 커지는 몫(세로 10%)·두께·바닥 그림자(0 20px 60px)까지 담는다.
    // 넉넉히 잡을수록 캔버스가 커지므로 딱 필요한 만큼만.
    const bw = Math.max(...poses.map((p) => p.bw));
    const bh = Math.max(...poses.map((p) => p.bh));
    const padX = bw * 0.02 + 84;
    const padTop = bh * 0.11 + 24;
    const padBottom = Math.max(padTop, 104);
    const x0 = Math.max(0, Math.floor(Math.min(...poses.map((p) => p.left)) - padX));
    const y0 = Math.max(0, Math.floor(Math.min(...poses.map((p) => p.bottom - p.bh)) - padTop));
    const x1 = Math.min(window.innerWidth, Math.ceil(Math.max(...poses.map((p) => p.left + p.bw)) + padX));
    const y1 = Math.min(window.innerHeight, Math.ceil(Math.max(...poses.map((p) => p.bottom)) + padBottom));
    ox = x0;
    oy = y0;
    sw = x1 - x0;
    sh = y1 - y0;
    stage.style.left = `${ox}px`;
    stage.style.top = `${oy}px`;
    stage.style.width = `${sw}px`;
    stage.style.height = `${sh}px`;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of canvases) {
      c.width = Math.round(sw * dpr);
      c.height = Math.round(sh * dpr);
      c.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  };
  const local = (p: Pose): Pose => ({ ...p, left: p.left - ox, bottom: p.bottom - oy });

  // 바닥 그림자 — 목업의 box-shadow 와 같다.
  const shadow = div(stage, "box-shadow:0 20px 60px rgba(0,0,0,.25)");
  // 금속 몸체 — 둥근 모서리까지 면을 잘게 쪼개 캔버스에 칠한다(아래 solid).
  const canvas = () => {
    const c = document.createElement("canvas");
    c.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%";
    stage.appendChild(c);
    canvases.push(c);
    return c.getContext("2d");
  };
  /**
   * 검정 면·금속·어둠은 전부 캔버스에 칠한다 — 캔버스는 그린 그대로만 보이므로
   * 자름을 놓쳐 검정이 번지는 일이 없다. 화면(복제본)이 그 사이에 끼어야 해서 석 장이다.
   *  under — 고정된 반쪽의 몸체와 검정 면
   *  (고정된 반쪽의 화면)
   *  mid   — 그 화면 위의 어둠 · 덮개 그림자, 덮개의 몸체와 검정 면
   *  (덮개의 화면)
   *  over  — 덮개 화면 위의 어둠, 접히는 골
   */
  const under = canvas();
  const rearSlot = div(stage, "inset:0");
  const mid = canvas();
  const coverSlot = div(stage, "inset:0");
  const over = canvas();

  let raf = 0;
  let done = false;
  let fade = 0;
  /** @param soft 다 돌고 끝난 경우 — 진짜 화면 위에서 잠깐 겹쳐 녹인다. 복제본과 진짜
   *  화면은 영상 장면·잠깐 뜨는 조작 버튼 같은 게 조금씩 달라, 뚝 갈아끼우면 깜빡인다. */
  const finish = (soft = false) => {
    if (!done) {
      done = true;
      cancelAnimationFrame(raf);
      clearTimeout(guard);
      document.removeEventListener("visibilitychange", hard);
      target.hide(false);
      if (soft) {
        const shown = target.indicator ? target.screen() : null;
        if (mine.homeIndicator && shown) flashHomeIndicator(shown);
        // 그림자는 진짜 목업 것이 이어받는다 — 둘이 겹치면 잠깐 짙어진다.
        shadow.style.display = "none";
        stage.style.transition = `opacity ${HANDOFF_MS}ms linear`;
        requestAnimationFrame(() => (stage.style.opacity = "0"));
        fade = window.setTimeout(hard, HANDOFF_MS + 80);
        return;
      }
    }
    clearTimeout(fade);
    stage.remove();
    if (running.get(target.key) === hard) running.delete(target.key);
  };
  const hard = () => finish();
  running.set(target.key, hard);
  // 탭이 가려지면 rAF 가 멈춘다 — 연출을 접고 바로 결과를 보여준다.
  const guard = window.setTimeout(hard, 4000);
  document.addEventListener("visibilitychange", hard);

  let outer: Pane | null = null;
  let innerLeft: Pane | null = null;
  let innerRight: Pane | null = null;
  const build = (make: Make, pose: Pose, isOuter: boolean) => {
    body = mine;
    // 바깥 화면의 흐림은 왼쪽 끝에서, 안쪽 화면은 오른쪽 끝에서 45% 지난 데서 시작한다.
    // 셋째 값은 가장 흐릴 때(바깥 반쯤 열림 · 안쪽 막 열림)의 거리다 — 아래 qOut · qIn.
    // 흐림이 없는 몸체는 또렷한 장 하나만 만든다(겹이 없으면 흐림도 없다).
    const steps = body.blur ? BLUR_STEPS : [];
    if (isOuter) outer = new Pane(coverSlot, make, pose, steps, 0, 0.72 * pose.w, false);
    else {
      const [anchor, unit] = [0.45 * pose.w, 0.22 * pose.w];
      // 고정된 반쪽은 힌지 바로 옆 띠만 살짝 흐려진다 — 작은 겹 둘이면 된다.
      innerRight = new Pane(rearSlot, make, pose, steps.slice(0, 2), anchor, unit, true);
      innerLeft = new Pane(coverSlot, make, pose, steps, anchor, unit, true);
    }
  };
  build(beforeMake, before, unfolding);

  /** @param angle 힌지 각도(0 = 접힘, π = 펼침). */
  const draw = (A: Pose, B: Pose, angle: number) => {
    // 여러 대가 같이 돌 수 있다 — 그릴 때마다 제 몸체를 다시 집는다.
    body = mine;
    const e = angle / Math.PI;
    const deg = e * 180;
    /**
     * 자리·크기는 각도보다 **먼저 끝난다**(양 끝 3% 는 제자리). 스프링은 끝에서 남은
     * 몇 도를 아주 천천히 기어가는데, 자리·크기까지 같이 기면 화면 그림이 몇 픽셀을
     * 소수점 단위로 미끄러지며 부들부들 떨린다(사용자 지적 2026-12-31: "접힐 때쯤,
     * 펼쳐질 때쯤 아직 떨림이 있어"). 끝 구간에선 그림이 진짜 화면과 똑같은 자리에
     * 가만히 있고 덮개 각도만 마저 닫힌다. 흐림·어둠은 그대로 각도(e)를 따른다.
     */
    const g = smooth(0.03, 0.97, e);
    const hx = lerp(A.left, B.left + B.bw / 2, g);
    const H = lerp(A.bh, B.bh, g);
    const half = lerp(A.bw, B.bw / 2, g);
    const cy = lerp(A.bottom, B.bottom, g) - H / 2;
    const m = lerp(A.m, B.m, g);
    const rim = 4 * lerp(A.k, B.k, g);
    const rO = lerp(A.rOuter, B.rOuter, g);
    const rS = lerp(A.rScreen, B.rScreen, g);
    const straight = 1 - clamp01(g * 2); // 힌지 쪽 라운드는 벌어지면 사라진다.
    const rH = A.rHinge * straight;
    const thick = lerp(A.thick, B.thick, g);
    const eye = half * EYE;
    // 보이는 면이 늘 같은 깊이에 있게 통째로 민다 — 접힘(바깥 면이 두께만큼 위)과
    // 펼침(안쪽 면)이 둘 다 진짜 목업과 같은 크기로 찍힌다.
    // 다 펴질 즈음(165° → 175°)엔 0 으로 맞춰 둔다 — 남은 몇 도 동안 이 값이 소수점
    // 아래에서 계속 줄면 안쪽 그림의 크기가 프레임마다 달라져 글자가 떨린다.
    const lift = ((-thick * (1 + Math.cos(angle))) / 2) * (1 - smooth(165, 175, deg));
    /** @param n 안쪽 면에서 바깥 면 쪽으로 잰 깊이(0 = 안쪽 면, thick = 바깥 면). */
    const project = (pts: Pt[], a: number, n = 0) =>
      pts.map(([u, v]): Pt => {
        const s = eye / (eye - (u * Math.sin(a) + n * Math.cos(a) + lift));
        return [hx + (u * Math.cos(a) - n * Math.sin(a)) * s, cy + v * s];
      });
    /**
     * 화면 창 — 기울어진 화면 둘레(u0 ~ u1) 안에 드는 가장 큰 **반듯한** 둥근 네모.
     * 그림은 기울지 않아 키가 힌지 쪽 높이 그대로다. 그래서 창의 위아래는 그림(또는 더
     * 낮은 쪽 변)에 맞추고, 모서리는 둘레의 둥근 모서리가 그 높이까지 내려온 만큼만
     * 깎는다(원근으로 키가 커진 끝에선 둥근 모서리가 그림 위로 비켜나 각이 진다).
     * @param a0 힌지 쪽 변만 다른 각으로 잴 때(바깥 화면 — 아래 aStick)
     * @returns [x, y, 폭, 높이, 왼쪽 모서리, 오른쪽 모서리]
     */
    const windowOf = (
      u0: number, u1: number, a: number, n: number, r0: number, r1: number, picH: number,
      a0 = a,
    ) => {
      const hh = H / 2 - m;
      const grow = (u: number, t: number) =>
        eye / (eye - (u * Math.sin(t) + n * Math.cos(t) + lift));
      const [[x0]] = project([[u0, 0]], a0, n);
      const [[x1]] = project([[u1, 0]], a, n);
      const [s0, s1] = [grow(u0, a0), grow(u1, a)];
      const top = Math.min(picH / 2, hh * s0, hh * s1);
      const round = (r: number, sc: number) => Math.max(0, r * sc - (hh * sc - top));
      const [ra, rb] = [round(r0, s0), round(r1, s1)];
      return x0 <= x1
        ? [x0, cy - top, x1 - x0, 2 * top, ra, rb]
        : [x1, cy - top, x0 - x1, 2 * top, rb, ra];
    };
    const fill = (g: CanvasRenderingContext2D | null, pts: Pt[], style: string | CanvasGradient) => {
      if (!g) return;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fillStyle = style;
      g.fill();
    };
    for (const g of [under, mid, over]) g?.clearRect(0, 0, sw, sh);
    const face = panel(
      rim * straight,
      half - rim,
      H / 2 - rim,
      rO - rim,
      Math.max(0, rH - rim),
    );
    const innerScreen = panel(-0.5, half - m, H / 2 - m, rS, 0);
    // 지금 보이는 덮개의 면 — 90° 전에는 바깥 면, 지나면 안쪽 면.
    const front = deg < 90 ? thick : 0;

    const freeX = project([[half, 0]], angle, front)[0][0];
    const shadowLeft = Math.min(hx, freeX);
    shadow.style.left = `${shadowLeft}px`;
    shadow.style.top = `${cy - H / 2}px`;
    shadow.style.width = `${hx + half - shadowLeft}px`;
    shadow.style.height = `${H}px`;
    shadow.style.borderRadius = `${rO}px`;

    /**
     * 금속 몸체 한 덩어리 — 둘레(둥근 모서리 포함)를 따라, 그리고 두께 방향의 둥근
     * 단면을 따라 면을 잘게 쪼개 하나씩 칠한다. 면마다 법선을 구해 반사를 정하므로
     * 옆면의 무늬가 모서리를 따라 휘어 돌고, 덮개가 도는 대로 흘러간다
     * (사용자 지적 2026-12-31: "곡선 부분은 처리 못 한 거 같은데" — 곧은 띠에 가로
     * 그라데이션만 깔아 모서리를 도는 면이 없었다).
     * @param a 판이 돈 각. @param n0 안쪽 면의 깊이(고정된 반쪽은 -thick).
     */
    const solid = (g: CanvasRenderingContext2D | null, a: number, n0: number) => {
      if (!g) return;
      // 모서리를 더 잘게 — 조각이 눈에 띄지 않게.
      const ring = panel(0, half, H / 2, rO, rH, 20);
      const nor = normals(ring);
      const rd = thick * WALL_ROUND;
      // 단면 — [면 안쪽으로 파고든 폭, 깊이, 법선이 면 쪽으로 선 각(도)].
      const prof: [number, number, number][] = [];
      const K = 9;
      for (let i = 0; i <= K; i++) {
        const t = (Math.PI / 2) * (1 - i / K);
        const bend = Math.atan2(Math.sin(t) / rd, Math.cos(t) / rim);
        prof.push([
          rim * (1 - Math.cos(t)),
          thick - rd + rd * Math.sin(t),
          lerp(WALL_BULGE, 90, bend / (Math.PI / 2)),
        ]);
      }
      for (let i = 1; i < 6; i++)
        prof.push([0, lerp(thick - rd, rd, i / 6), lerp(WALL_BULGE, -WALL_BULGE, i / 6)]);
      for (let i = 0; i <= K; i++) {
        const t = (Math.PI / 2) * (i / K);
        const bend = Math.atan2(Math.sin(t) / rd, Math.cos(t) / rim);
        prof.push([
          rim * (1 - Math.cos(t)),
          rd - rd * Math.sin(t),
          -lerp(WALL_BULGE, 90, bend / (Math.PI / 2)),
        ]);
      }
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // 점마다 화면 좌표·시점 공간 좌표·법선.
      const grid = ring.map(([u, v], i) =>
        prof.map(([d, n, bend]) => {
          const pu = u - nor[i][0] * d;
          const pv = v - nor[i][1] * d;
          const pn = n + n0;
          const X = pu * ca - pn * sa;
          const Z = pu * sa + pn * ca + lift;
          const k = eye / (eye - Z);
          const cb = Math.cos((bend * Math.PI) / 180);
          const sb = Math.sin((bend * Math.PI) / 180);
          return {
            x: hx + X * k, y: cy + pv * k, X, Y: pv, Z,
            nx: cb * nor[i][0] * ca - sb * sa,
            ny: cb * nor[i][1],
            nz: cb * nor[i][0] * sa + sb * ca,
          };
        }),
      );
      // 안테나 띠 — 위·아래 변 쪽에 가까운 곧은 구간 위의 좁은 띠.
      const band = Math.max(1.2, 0.012 * H);
      const vBand = H / 2 - 1.25 * rO;
      // 조각을 하나씩 칠하면 한 프레임에 수천 번 그리게 돼 그래픽 카드가 밀린다
      // (주변이 검게 깜빡이던 원인의 하나). 같은 색끼리 한 길로 묶어 한 번에 칠한다.
      const bins = new Map<string, Path2D>();
      const quad = (p: { x: number; y: number }[], fill: string) => {
        let path = bins.get(fill);
        if (!path) bins.set(fill, (path = new Path2D()));
        path.moveTo(p[0].x, p[0].y);
        for (let k = 1; k < p.length; k++) path.lineTo(p[k].x, p[k].y);
        path.closePath();
      };
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length;
        // 힌지 쪽 옆면은 다른 반쪽에 가려 안 보인다 — 다 펴졌을 때 접힌 자리에 실선으로
        // 비치지 않게 둥근 모서리(테)만 남긴다.
        const hinge = nor[i][0] < -0.7 && nor[j][0] < -0.7;
        // 반지름 0 인 모서리는 점이 겹친다 — 넓이 없는 조각이 실선으로 찍히지 않게 건너뛴다.
        if (Math.hypot(ring[j][0] - ring[i][0], ring[j][1] - ring[i][1]) < 1e-3) continue;
        for (let k = 0; k + 1 < prof.length; k++) {
          if (hinge && (!straight || (k >= K && k <= K + 5))) continue;
          const q = [grid[i][k], grid[j][k], grid[j][k + 1], grid[i][k + 1]];
          let nx = 0, ny = 0, nz = 0, X = 0, Y = 0, Z = 0;
          for (const c of q) {
            nx += c.nx; ny += c.ny; nz += c.nz; X += c.X; Y += c.Y; Z += c.Z;
          }
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl; ny /= nl; nz /= nl;
          // 눈 쪽을 향한 면만 — 원근까지 넣어 따진다.
          const ex = -X / 4, ey = -Y / 4, ez = eye - Z / 4;
          const el = Math.hypot(ex, ey, ez);
          const facing = (nx * ex + ny * ey + nz * ez) / el;
          if (facing <= 0) continue;
          let v = metalAt((Math.acos(Math.min(1, facing)) * 180) / Math.PI);
          // 빛은 위에서 온다 — 위를 본 면은 조명을, 아래를 본 면은 바닥의 어둠을 비춘다.
          v = lerp(v, body.topLevel, body.topMix * smooth(0.35, 0.8, -ny));
          v *= lerp(1, body.bottomKeep, smooth(0.3, 0.85, ny));
          quad(q, metalRgb(Math.round(v * 120) / 120));
        }
        // 곧은 세로 변(바깥 끝) 위의 안테나 띠.
        const [u0, v0] = ring[i];
        const [u1, v1] = ring[j];
        if (
          body.antenna &&
          Math.abs(u0 - u1) < 1e-6 && Math.abs(nor[i][0]) > 0.99 && Math.abs(v1 - v0) > 4 * band
        ) {
          for (const at of [-vBand, vBand - band]) {
            const t0 = (at - v0) / (v1 - v0);
            const t1 = (at + band - v0) / (v1 - v0);
            if (Math.min(t0, t1) < 0 || Math.max(t0, t1) > 1) continue;
            for (let k = 0; k + 1 < prof.length; k++) {
              const A = grid[i][k], B = grid[j][k], C = grid[j][k + 1], D = grid[i][k + 1];
              const nzAvg = A.nz + C.nz;
              const exz = eye - (A.Z + C.Z) / 2;
              if (-(A.nx + C.nx) * (A.X + C.X) / 2 + nzAvg * exz <= 0) continue;
              const mix = (p: typeof A, r: typeof A, t: number) => ({
                x: lerp(p.x, r.x, t), y: lerp(p.y, r.y, t),
              });
              quad([mix(A, B, t0), mix(A, B, t1), mix(D, C, t1), mix(D, C, t0)], ANTENNA);
            }
          }
        }
      }
      // 안테나 띠는 금속 위에 얹히므로 맨 나중에.
      const bands = bins.get(ANTENNA);
      bins.delete(ANTENNA);
      if (bands) bins.set(ANTENNA, bands);
      g.lineWidth = 0.6;
      g.lineJoin = "round";
      for (const [color, path] of bins) {
        g.fillStyle = color;
        g.strokeStyle = color;
        g.fill(path);
        g.stroke(path); // 조각 사이 틈을 메운다.
      }
    };
    solid(under, 0, -thick);
    fill(under, project(face, 0), "#000");

    // 안쪽 그림은 고정된 반쪽의 면(깊이 lift)에 평평하게 놓인다.
    const depth = eye / (eye - lift);
    const kB = ((B.k * H) / B.bh) * depth;
    const inX = hx - (B.w * kB) / 2;
    const inY = cy - (B.h * kB) / 2;
    const inW = B.w * kB;
    // 안쪽 화면의 흐림 — 오른쪽 끝에서 45% 지난 데서 시작해 왼쪽 끝으로 갈수록 세진다.
    const wIn = Math.max(1 - e, 1e-4);
    const qIn = (0.55 * B.w) / (2.5 * wIn);
    const innerBlur = (fromRight: number) =>
      clamp01(((fromRight / B.w - 0.45) / 0.55) * 2.5 * wIn);
    if (deg > 1 && innerRight) {
      innerRight.draw(windowOf(-0.5, half - m, 0, 0, 0, rS, B.h * kB), inX, inY, kB, qIn);
      fill(mid, project(innerScreen, 0), `rgba(0,0,0,${(1 - smooth(2, 20, deg)).toFixed(3)})`);
    } else innerRight?.hide();

    // 덮개 그림자 — 덮개 끝에서 고정된 반쪽 위로 떨어진다. 설수록 옅어진다.
    const edgeIn = project([[half, 0]], angle)[0][0];
    const cast = Math.max(0, Math.cos(angle)) * smooth(0, 12, deg);
    if (cast && mid) {
      const grad = mid.createLinearGradient(edgeIn, 0, edgeIn + 0.5 * half, 0);
      grad.addColorStop(0, `rgba(0,0,0,${(0.6 * cast).toFixed(3)})`);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      fill(mid, project(face, 0), grad);
    }
    solid(mid, angle, 0);
    fill(mid, project(face, angle, front), "#000");

    // 도는 반쪽 위의 점 t(0 = 힌지, 1 = 바깥 끝)가 화면에 찍히는 x.
    const along = (t: number) => project([[t * half, 0]], angle, front)[0][0];
    const T = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
    // 딱 모로 섰을 때는 화면이 실선이라 안 그린다.
    const edgeOn = Math.abs(Math.cos(angle)) < 0.02;
    if (deg < 90) {
      innerLeft?.hide();
      if (edgeOn || !outer || !over) outer?.hide();
      else {
        // 바깥 화면 — 반쯤 열렸을 때 가장 흐리다.
        const kA = (A.k * H) / A.bh;
        // 그림은 기울지 않고, 바깥 면의 힌지 쪽 끝을 따라 옆으로만 움직인다.
        // 다만 다 접힐 즈음(15° → 3°)엔 미리 제자리에 붙여 둔다 — 바깥 면은 힌지 축에서
        // 두께만큼 떨어져 있어 마지막 몇 도에도 옆으로 1~2px 을 천천히 기는데, 그림이
        // 그걸 따라가면 소수점 단위로 미끄러지며 떨린다. 테(캔버스)만 마저 움직인다.
        const aStick = angle * smooth(3, 15, deg);
        const x0 = project([[m, 0]], aStick, thick)[0][0];
        const wOut = Math.max(clamp01(1 - 2 * Math.abs(e - 0.5)) / 2, 1e-4);
        const rHingeS = A.rScreenHinge * straight;
        outer.draw(
          windowOf(m, half - m, angle, thick, rHingeS, rS, A.h * kA, aStick),
          x0, cy - (A.h * kA) / 2, kA,
          (0.9 * A.w) / (2.5 * wOut),
        );
        const rimOut = project(panel(m, half - m, H / 2 - m, rS, rHingeS), angle, thick);
        fill(
          over,
          rimOut,
          tone(
            over,
            T.map((t): [number, number] => {
              const px = along(t);
              const wipe = lerp(1, 1 - smooth(0, 1, t), clamp01(2.75 * wOut));
              const blur = clamp01(((px - x0) / kA / A.w / 0.9) * 2.5 * wOut);
              return [px, lerp(MIN_LIGHT, 1, wipe) * blurLight(blur)];
            }),
          ),
        );
      }
    } else {
      outer?.hide();
      if (edgeOn || !innerLeft || !over) innerLeft?.hide();
      else {
        innerLeft.draw(windowOf(-0.5, half - m, angle, 0, 0, rS, B.h * kB), inX, inY, kB, qIn);
        const rimIn = project(innerScreen, angle);
        fill(
          over,
          rimIn,
          tone(
            over,
            T.map((t): [number, number] => {
              const px = along(t);
              const fromRight = (inX + inW - px) / kB;
              const wipe = lerp(1, 1 - smooth(0, 1, t), clamp01(2.75 * wIn));
              // 왼쪽 끝으로 갈수록 한 번 더 어두워진다(애플 셰이더의 inner shadow).
              const edge = lerp(
                1, smooth(0.05, 0.5, 1 - fromRight / B.w), smooth(0, 0.55, wIn),
              );
              return [px, lerp(MIN_LIGHT, 1, wipe * edge) * blurLight(innerBlur(fromRight))];
            }),
          ),
        );
      }
    }

    // 접히는 골 — 덮개 쪽은 어둡고 고정된 쪽은 빛이 살짝 걸린다. 펴지면 사라진다.
    const fold = deg >= 90 ? Math.sin(angle) : 0;
    if (fold && over) {
      const cw = 0.09 * half;
      const ch = (H / 2 - m) * depth;
      const grad = over.createLinearGradient(hx - cw, 0, hx + cw, 0);
      const at = (px: number) => clamp01((px - (hx - cw)) / (2 * cw));
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(at(hx - 1), `rgba(0,0,0,${(0.55 * fold).toFixed(3)})`);
      grad.addColorStop(at(hx + 1), `rgba(255,255,255,${(0.14 * fold).toFixed(3)})`);
      grad.addColorStop(at(hx + cw * 0.7), "rgba(255,255,255,0)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      over.fillStyle = grad;
      over.fillRect(hx - cw, cy - ch, 2 * cw, 2 * ch);
    }
  };

  // 바뀐 화면이 자리 잡을 때까지는 바뀌기 전 모습 그대로 세워 둔다.
  const start = unfolding ? 0 : Math.PI;
  place([before]);
  const first = local(before);
  draw(first, first, start);
  if (!unfolding) {
    // 펼침 한 가지로는 접힘 자리를 모르니, 반쪽이 곧 접힘 크기인 셈으로 세운다.
    const asFolded = { ...first, left: first.left + first.bw / 2, bw: first.bw / 2 };
    draw(asFolded, first, start);
  }
  target.hide(true);

  const settle = (n: number) => {
    if (done) return;
    if (n > 0) {
      raf = requestAnimationFrame(() => settle(n - 1));
      return;
    }
    const now = target.screen();
    if (!now) return hard();
    body = mine;
    const after = readPose(now, target);
    build(snapshot(now, target), after, !unfolding);
    // 이제 양쪽 자리를 다 안다 — 무대를 둘을 합친 자리로 넓힌다.
    place([before, after]);
    const A = local(unfolding ? before : after);
    const B = local(unfolding ? after : before);
    let t0 = 0;
    let frames = 0;
    const tick = (t: number) => {
      if (done) return;
      if (!t0) t0 = t;
      // 임계 감쇠 스프링 — 빨리 벌어지고 끝에서 천천히 자리 잡는다.
      const wt = (SPRING_W * (t - t0)) / 1000;
      // 스프링은 끝에 한없이 가까워지기만 한다 — TURN_MS 에 딱 닿게 늘여 맞춘다(0.3%).
      const wEnd = (SPRING_W * TURN_MS) / 1000;
      const reach = 1 - (1 + wEnd) * Math.exp(-wEnd);
      const p = t - t0 >= TURN_MS ? 1 : Math.min(1, (1 - (1 + wt) * Math.exp(-wt)) / reach);
      draw(A, B, Math.PI * (unfolding ? p : 1 - p));
      // 영상은 세 프레임에 한 번 진짜 화면의 지금 장면으로 맞춘다.
      if (++frames % 3 === 0) for (const pane of [outer, innerRight, innerLeft]) pane?.refresh();
      if (p >= 1) return finish(true);
      raf = requestAnimationFrame(tick);
    };
    draw(A, B, start);
    raf = requestAnimationFrame(tick);
  };
  return () => {
    if (!done) raf = requestAnimationFrame(() => settle(2));
  };
}

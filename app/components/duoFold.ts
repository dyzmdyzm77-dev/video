"use client";

// ============================================================================
// iPhone Duo 접힘 ↔ 펼침 전환 (데스크톱 미리보기 전용)
// ============================================================================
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
// 다각형으로 계산해 clip-path 로 오려 낸다. 진짜 화면은 그동안 숨겨 뒀다가 끝나면 편다.
// ============================================================================

/** 힌지 스프링 — 애플 제품 페이지의 열고 닫기와 같다(0.7초 · 튕김 없음). */
const SPRING_W = (2 * Math.PI) / 0.7;
const TURN_MS = 1150;
/** 흐림을 나눠 그릴 겹(앱 px) — 반경을 매 프레임 바꾸면 느려서, 고정된 겹을 섞는다. */
const BLUR_STEPS = [3, 9, 27, 81];
/** 흐림이 시작되는 반경. 애플 셰이더의 밉 단계 L 이 대략 0.5 × 2^L px 이다. */
const BLUR_BASE = 0.5;
/** 가장 어두운 곳의 밝기(애플 셰이더의 minShading). */
const MIN_LIGHT = 0.1;
/** 시점 거리 — 반쪽 폭의 배수. 작을수록 원근이 세다. */
const EYE = 6;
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
function metal(deg: number, gain = 1): string {
  const a = Math.min(90, Math.abs(deg));
  let i = 1;
  while (i < METAL.length - 1 && METAL[i][0] < a) i++;
  const [a0, v0] = METAL[i - 1];
  const [a1, v1] = METAL[i];
  const v = lerp(v0, v1, (a - a0) / (a1 - a0)) * gain;
  return `rgb(${METAL_DARK.map((c, k) => Math.round(lerp(c, METAL_LIGHT[k], v))).join(",")})`;
}
/** 앞에서 본 테(화면 둘레의 얇은 고리) — 위에서 빛을 받아 위가 밝고 아래가 어둡다.
 *  [자리(0 = 위, 1 = 아래), 색]. globals.css 의 Duo 목업 색과 같아야 처음·끝이 안 튄다. */
const RING: [number, number[]][] = [
  [0, [250, 248, 243]], [0.15, [210, 207, 200]], [0.85, [196, 193, 186]], [1, [142, 139, 132]],
];
/** 옆면이 얼마나 볼록한가 — 평평한 가운데에서도 법선이 ±이만큼(도) 돈다. */
const WALL_BULGE = 22;
/** 옆면 모서리(앞·뒤 면과 만나는 곳)의 둥근 반지름 — 두께의 배수. */
const WALL_ROUND = 0.32;
/** 반쪽 하나의 두께(mm). 애플이 공개한 3D 모델에서 바깥 화면 면과 힌지 축 사이가
 *  5.5mm 다. */
const THICK_MM = 5.5;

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

function readPose(frame: HTMLElement): Pose {
  const cs = getComputedStyle(document.documentElement);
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
    thick: (THICK_MM / (v("--device-mm-per-dp") || 0.165)) * k,
    left: r.left - m,
    bottom: r.bottom + m,
    bw: r.width + m * 2,
    bh: r.height + m * 2,
  };
}

/** 지금 화면의 복제본을 만드는 함수. 문서 루트의 값이 바뀌어도 모양이 안 변하게
 *  변수와, 루트 속성(data-punch)을 보는 상태바·카메라 구멍을 굳혀 둔다. */
function snapshot(frame: HTMLElement): () => HTMLElement {
  const root = document.documentElement;
  const master = frame.cloneNode(true) as HTMLElement;
  master.dataset.foldClone = "";
  for (const name of Array.from(root.style))
    if (name.startsWith("--"))
      master.style.setProperty(name, root.style.getPropertyValue(name));
  const from = frame.querySelectorAll<HTMLElement>("*");
  const to = master.querySelectorAll<HTMLElement>("*");
  const scrolled: [number, number, number][] = [];
  const stills: HTMLCanvasElement[] = [];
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
      } catch {}
    }
  });
  return () => {
    const copy = master.cloneNode(true) as HTMLElement;
    if (stills.length) {
      const all = master.querySelectorAll("canvas");
      copy.querySelectorAll("canvas").forEach((cv, i) => {
        if (stills.includes(all[i])) cv.getContext("2d")?.drawImage(all[i], 0, 0);
      });
    }
    if (scrolled.length) {
      // 스크롤 위치는 복제되지 않는다. 문서에 붙은 뒤라야 먹는다.
      const els = copy.querySelectorAll<HTMLElement>("*");
      queueMicrotask(() => {
        for (const [i, top, left] of scrolled) {
          els[i].scrollTop = top;
          els[i].scrollLeft = left;
        }
      });
    }
    return copy;
  };
}

const div = (parent: HTMLElement, css: string) => {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;${css}`;
  parent.appendChild(el);
  return el;
};

/** 반쪽 판의 둥근 네모(u = 힌지에서 바깥으로, v = 위아래) 둘레 점. */
function panel(u0: number, u1: number, hh: number, rFree: number, rHinge: number): Pt[] {
  const pts: Pt[] = [];
  const N = 12;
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

/** 흐림 반경 r 이 되려면 흐림 세기(0~1)가 얼마여야 하나 — 애플 셰이더의 역산.
 *  세기 x 일 때 밉 단계가 8 × √(x / 0.75) 다. */
const blurNeed = (r: number) => {
  const level = Math.log2(Math.max(r, BLUR_BASE) / BLUR_BASE) / 8;
  return 0.75 * level * level;
};
/** 흐림 세기가 셀 때 같이 어두워지는 몫(흐림을 두 번 거치므로 제곱). */
const blurLight = (x: number) => {
  const l = lerp(0.25, 1, smooth(1.3, 0.9, Math.sqrt(x / 0.75)));
  return l * l;
};

/** 볼록 껍질 — 볼록한 덩어리(두께 있는 반쪽)가 화면에 찍히는 윤곽이다. */
function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: Pt, a: Pt, b: Pt) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const chain = (list: Pt[]) => {
    const out: Pt[] = [];
    for (const q of list) {
      while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], q) <= 0)
        out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...chain(p), ...chain(p.reverse())];
}

/** 복제 화면 한 장(또렷한 장 + 흐린 겹 + 어둠)을 담는 창. */
class Pane {
  readonly win: HTMLElement;
  private readonly sheets: HTMLElement[] = [];
  private readonly shade: HTMLElement;
  constructor(
    stage: HTMLElement,
    make: () => HTMLElement,
    pose: Pose,
    private readonly steps: number[],
  ) {
    this.win = div(stage, "inset:0;visibility:hidden");
    const size = `left:0;top:0;width:${pose.w}px;height:${pose.h}px;transform-origin:0 0`;
    for (const r of [0, ...steps]) {
      const sheet = div(this.win, size);
      // 흐린 결과를 한 번만 그려 두고 겹으로 쓰게 한다(will-change).
      const holder = r
        ? div(sheet, `inset:0;filter:blur(${r}px);will-change:transform`)
        : sheet;
      holder.appendChild(make());
      this.sheets.push(sheet);
    }
    this.shade = div(this.win, "inset:0");
  }
  /**
   * @param scale 앱 px → 페이지 px
   * @param blurAt 흐림 세기가 x 가 되는 자리(앱 px) — fromRight 면 오른쪽 끝에서 잰다
   * @param shade 어둠(CSS background, 페이지 좌표)
   */
  draw(
    clip: string,
    x: number,
    y: number,
    scale: number,
    blurAt: (x: number) => number,
    fromRight: boolean,
    shade: string,
  ) {
    this.win.style.visibility = "visible";
    this.win.style.clipPath = clip;
    const dir = fromRight ? "to left" : "to right";
    this.sheets.forEach((s, i) => {
      s.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
      if (!i) return;
      const from = Math.min(1e5, blurAt(blurNeed(i > 1 ? this.steps[i - 2] : 0)));
      const to = Math.min(1e5, blurAt(blurNeed(this.steps[i - 1])));
      // "visible" 로 두면 창을 숨겨도(hide) 이 겹만 남아 보인다 — 비워서 창을 따르게 한다.
      s.style.visibility = from > 5000 ? "hidden" : "";
      s.style.maskImage = `linear-gradient(${dir},transparent ${from.toFixed(1)}px,#000 ${Math.max(to, from + 0.1).toFixed(1)}px)`;
    });
    this.shade.style.background = shade;
  }
  hide() {
    this.win.style.visibility = "hidden";
  }
}

/** [페이지 x, 밝기] 점들을 어둠 그라디언트로. */
const shadeOf = (pts: [number, number][]) =>
  `linear-gradient(to right,${pts
    .sort((a, b) => a[0] - b[0])
    .map(([x, l]) => `rgba(0,0,0,${(1 - l).toFixed(3)}) ${x.toFixed(1)}px`)
    .join(",")})`;

let finishCurrent: (() => void) | null = null;

/**
 * apply 로 기기 크기를 바꾸면서 접고 펴는 전환을 보여준다. 보여줄 형편이 아니면
 * (가로로 돌린 상태 · 동작 줄이기 설정 · 화면 없음) 그냥 apply 만 한다.
 */
export function playDuoFold(unfolding: boolean, apply: () => void) {
  finishCurrent?.();
  const root = document.documentElement;
  const frame = liveFrame();
  if (
    !frame ||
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

  const before = readPose(frame);
  const beforeMake = snapshot(frame);
  const stage = document.createElement("div");
  stage.dataset.duoFold = "";
  stage.setAttribute("aria-hidden", "true");
  stage.inert = true;
  // 좌측 패널·칩 줄(z 10~16)보다는 아래, 목업보다는 위.
  stage.style.cssText =
    "position:fixed;inset:0;z-index:5;pointer-events:none;overflow:hidden";
  document.body.appendChild(stage);

  // 바닥 그림자 — 몸체 윤곽을 그대로 따라간다(목업의 box-shadow 0 20px 60px 와 같은 세기).
  const shadow = div(stage, "inset:0;filter:drop-shadow(0 20px 30px rgba(0,0,0,.25))");
  const shadowRear = div(shadow, "inset:0;background:#888");
  const shadowCover = div(shadow, "inset:0;background:#888");
  const rearBody = div(stage, "inset:0");
  const rearFace = div(stage, "inset:0;background:#000");
  const rearSlot = div(stage, "inset:0");
  // 덮개가 고정된 반쪽 위에 드리우는 그림자.
  const rearShade = div(stage, "inset:0");
  // 덮개의 윤곽(두께 포함) — 면을 그 위에 덮으면 남는 띠가 옆면이다.
  const coverSide = div(stage, "inset:0");
  // 바깥 끝의 옆면 — 반사 무늬는 여기에만 깔린다.
  const coverWall = div(coverSide, "inset:0");
  const coverBody = div(stage, "inset:0");
  const coverFace = div(stage, "inset:0;background:#000");
  const coverSlot = div(stage, "inset:0");
  // 화면이 접히는 자리의 골.
  const crease = div(stage, "inset:0");

  let raf = 0;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    clearTimeout(guard);
    document.removeEventListener("visibilitychange", finish);
    delete root.dataset.folding;
    stage.remove();
    finishCurrent = null;
  };
  finishCurrent = finish;
  // 탭이 가려지면 rAF 가 멈춘다 — 연출을 접고 바로 결과를 보여준다.
  const guard = window.setTimeout(finish, 4000);
  document.addEventListener("visibilitychange", finish);

  let outer: Pane | null = null;
  let innerLeft: Pane | null = null;
  let innerRight: Pane | null = null;
  const build = (make: () => HTMLElement, pose: Pose, isOuter: boolean) => {
    if (isOuter) outer = new Pane(coverSlot, make, pose, BLUR_STEPS);
    else {
      // 고정된 반쪽은 힌지 바로 옆 띠만 살짝 흐려진다 — 작은 겹 둘이면 된다.
      innerRight = new Pane(rearSlot, make, pose, BLUR_STEPS.slice(0, 2));
      innerLeft = new Pane(coverSlot, make, pose, BLUR_STEPS);
    }
  };
  build(beforeMake, before, unfolding);

  /** @param angle 힌지 각도(0 = 접힘, π = 펼침). */
  const draw = (A: Pose, B: Pose, angle: number) => {
    const e = angle / Math.PI;
    const hx = lerp(A.left, B.left + B.bw / 2, e);
    const H = lerp(A.bh, B.bh, e);
    const half = lerp(A.bw, B.bw / 2, e);
    const cy = lerp(A.bottom, B.bottom, e) - H / 2;
    const m = lerp(A.m, B.m, e);
    const rim = 4 * lerp(A.k, B.k, e);
    const rO = lerp(A.rOuter, B.rOuter, e);
    const rS = lerp(A.rScreen, B.rScreen, e);
    const straight = 1 - clamp01(e * 2); // 힌지 쪽 라운드는 벌어지면 사라진다.
    const rH = A.rHinge * straight;
    const thick = lerp(A.thick, B.thick, e);
    const eye = half * EYE;
    // 보이는 면이 늘 같은 깊이에 있게 통째로 민다 — 접힘(바깥 면이 두께만큼 위)과
    // 펼침(안쪽 면)이 둘 다 진짜 목업과 같은 크기로 찍힌다.
    const lift = (-thick * (1 + Math.cos(angle))) / 2;
    /** @param n 안쪽 면에서 바깥 면 쪽으로 잰 깊이(0 = 안쪽 면, thick = 바깥 면). */
    const project = (pts: Pt[], a: number, n = 0) =>
      pts.map(([u, v]): Pt => {
        const s = eye / (eye - (u * Math.sin(a) + n * Math.cos(a) + lift));
        return [hx + (u * Math.cos(a) - n * Math.sin(a)) * s, cy + v * s];
      });
    const poly = (pts: Pt[]) =>
      `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}px ${y.toFixed(2)}px`).join(",")})`;
    const body = panel(0, half, H / 2, rO, rH);
    const face = panel(
      rim * straight,
      half - rim,
      H / 2 - rim,
      rO - rim,
      Math.max(0, rH - rim),
    );
    const innerScreen = panel(-0.5, half - m, H / 2 - m, rS, 0);
    const deg = (angle * 180) / Math.PI;
    // 지금 보이는 덮개의 면 — 90° 전에는 바깥 면, 지나면 안쪽 면.
    const front = deg < 90 ? thick : 0;

    const rearClip = poly(project(body, 0));
    const side = poly(hull([...project(body, angle), ...project(body, angle, thick)]));
    shadowRear.style.clipPath = rearClip;
    shadowCover.style.clipPath = side;
    rearBody.style.clipPath = rearClip;
    rearFace.style.clipPath = poly(project(face, 0));

    // 테(고리) — 위에서 받는 빛. 면이 비스듬해지면 주변 어둠을 비춰 어두워진다.
    const top = cy - H / 2;
    const ring = (gain: number) =>
      `linear-gradient(to bottom,${RING.map(
        ([t, c]) =>
          `rgb(${c.map((x, k) => Math.round(lerp(METAL_DARK[k], x, gain))).join(",")}) ${(top + t * H).toFixed(1)}px`,
      ).join(",")})`;
    rearBody.style.background = ring(1);
    const tilt = deg < 90 ? deg : 180 - deg;
    coverBody.style.background = ring(lerp(1, 0.3, smooth(35, 65, tilt)));

    // 옆면 — 바깥 끝의 두께. 단면은 가운데가 살짝 볼록하고 앞·뒤 면과 둥글게 만난다.
    // 단면을 따라가며 법선을 구해 반사를 칠하므로 덮개가 도는 대로 무늬가 흐른다.
    const rc = thick * WALL_ROUND;
    const stops: [number, string][] = [];
    const put = (u: number, n: number, bend: number) => {
      const phi = deg - 90 + bend; // 시선에서 벗어난 각(0 = 정면).
      if (Math.abs(phi) >= 90) return;
      stops.push([project([[u, 0]], angle, n)[0][0], metal(phi)]);
    };
    for (let i = 0; i <= 6; i++) {
      const g = (Math.PI / 2) * (1 - i / 6);
      put(half - rc + rc * Math.cos(g), thick - rc + rc * Math.sin(g),
        lerp(90, WALL_BULGE, i / 6));
    }
    for (let i = 1; i < 8; i++)
      put(half, lerp(thick - rc, rc, i / 8), lerp(WALL_BULGE, -WALL_BULGE, i / 8));
    for (let i = 0; i <= 6; i++) {
      const g = (-Math.PI / 2) * (i / 6);
      put(half - rc + rc * Math.cos(g), rc + rc * Math.sin(g),
        lerp(-WALL_BULGE, -90, i / 6));
    }
    stops.sort((p, q) => p[0] - q[0]);
    // 위·아래 끝은 모서리를 돌아 나가는 면이라 어둠이 비치고, 그 안쪽에 안테나 띠가 있다.
    const edge = project([[half, -H / 2], [half, H / 2]], angle, front);
    const y0 = edge[0][1];
    const y1 = edge[1][1];
    const rr = (rO * (y1 - y0)) / H;
    const band = Math.max(1, 0.012 * (y1 - y0));
    const dark = (o: number) => `rgba(17,15,2,${o})`;
    const antenna = "rgba(176,172,161,.9)";
    const ends = [
      `${dark(0.92)} ${y0.toFixed(1)}px`,
      `${dark(0.85)} ${(y0 + 0.3 * rr).toFixed(1)}px`,
      `${dark(0)} ${(y0 + rr).toFixed(1)}px`,
      `${dark(0)} ${(y0 + 1.3 * rr).toFixed(1)}px`,
      `${antenna} ${(y0 + 1.3 * rr).toFixed(1)}px`,
      `${antenna} ${(y0 + 1.3 * rr + band).toFixed(1)}px`,
      `${dark(0)} ${(y0 + 1.3 * rr + band).toFixed(1)}px`,
      `${dark(0)} ${(y1 - 1.3 * rr - band).toFixed(1)}px`,
      `${antenna} ${(y1 - 1.3 * rr - band).toFixed(1)}px`,
      `${antenna} ${(y1 - 1.3 * rr).toFixed(1)}px`,
      `${dark(0)} ${(y1 - 1.3 * rr).toFixed(1)}px`,
      `${dark(0)} ${(y1 - rr).toFixed(1)}px`,
      `${dark(0.85)} ${(y1 - 0.3 * rr).toFixed(1)}px`,
      `${dark(0.92)} ${y1.toFixed(1)}px`,
    ].join(",");
    const lo = stops.length ? stops[0][0] : 0;
    const hi = stops.length ? stops[stops.length - 1][0] : 0;
    coverSide.style.clipPath = side;
    // 원근 때문에 보이는 위·아랫면 — 윗면은 빛을 받고 아랫면은 그늘이다.
    coverSide.style.background = `linear-gradient(to bottom,${metal(24)} ${top.toFixed(1)}px,${metal(70)} ${(top + H).toFixed(1)}px)`;
    coverWall.style.clipPath = poly([[lo, 0], [hi, 0], [hi, 1e5], [lo, 1e5]]);
    coverWall.style.background =
      stops.length > 1
        ? `linear-gradient(to bottom,${ends}),linear-gradient(to right,${stops
            .map(([x, c]) => `${c} ${x.toFixed(1)}px`)
            .join(",")})`
        : "none";
    coverBody.style.clipPath = poly(project(body, angle, front));
    coverFace.style.clipPath = poly(project(face, angle, front));

    const edgeIn = project([[half, 0]], angle)[0][0];
    // 덮개 그림자 — 덮개 끝에서 고정된 반쪽 위로 떨어진다. 설수록 옅어진다.
    rearShade.style.clipPath = poly(project(face, 0));
    const cast = Math.max(0, Math.cos(angle)) * smooth(0, 12, deg);
    rearShade.style.background = cast
      ? `linear-gradient(to right,rgba(0,0,0,${(0.6 * cast).toFixed(3)}) ${edgeIn.toFixed(1)}px,rgba(0,0,0,0) ${(edgeIn + 0.5 * half).toFixed(1)}px)`
      : "none";

    // 접히는 골 — 덮개 쪽은 어둡고 고정된 쪽은 빛이 살짝 걸린다. 펴지면 사라진다.
    const depth = eye / (eye - lift);
    const fold = deg >= 90 ? Math.sin(angle) : 0;
    const cw = 0.09 * half;
    const ch = (H / 2 - m) * depth;
    crease.style.clipPath = poly([
      [hx - cw, cy - ch], [hx + cw, cy - ch], [hx + cw, cy + ch], [hx - cw, cy + ch],
    ]);
    crease.style.background = fold
      ? `linear-gradient(to right,rgba(0,0,0,0) ${(hx - cw).toFixed(1)}px,rgba(0,0,0,${(0.55 * fold).toFixed(3)}) ${(hx - 1).toFixed(1)}px,rgba(255,255,255,${(0.14 * fold).toFixed(3)}) ${(hx + 1).toFixed(1)}px,rgba(255,255,255,0) ${(hx + cw * 0.7).toFixed(1)}px)`
      : "none";

    // 안쪽 그림은 고정된 반쪽의 면(깊이 lift)에 평평하게 놓인다.
    const kB = ((B.k * H) / B.bh) * depth;
    const inX = hx - (B.w * kB) / 2;
    const inY = cy - (B.h * kB) / 2;
    const inW = B.w * kB;
    // 안쪽 화면의 흐림 — 오른쪽 끝에서 45% 지난 데서 시작해 왼쪽 끝으로 갈수록 세진다.
    const wIn = Math.max(1 - e, 1e-4);
    const innerAt = (x: number) => (0.45 + (x * 0.55) / (2.5 * wIn)) * B.w;
    const innerBlur = (fromRight: number) =>
      clamp01(((fromRight / B.w - 0.45) / 0.55) * 2.5 * wIn);
    // 도는 반쪽 위의 점 t(0 = 힌지, 1 = 바깥 끝)가 화면에 찍히는 x.
    const along = (t: number) => project([[t * half, 0]], angle, front)[0][0];
    const T = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
    if (deg > 1)
      innerRight?.draw(
        poly(project(innerScreen, 0)),
        inX, inY, kB, innerAt, true,
        `rgba(0,0,0,${(1 - smooth(2, 20, deg)).toFixed(3)})`,
      );
    else innerRight?.hide();

    if (deg < 90) {
      // 바깥 화면 — 반쯤 열렸을 때 가장 흐리다.
      const kA = (A.k * H) / A.bh;
      // 그림은 기울지 않고, 바깥 면의 힌지 쪽 끝을 따라 옆으로만 움직인다.
      const x0 = project([[m, 0]], angle, thick)[0][0];
      const wOut = Math.max(clamp01(1 - 2 * Math.abs(e - 0.5)) / 2, 1e-4);
      const screen = panel(
        m, half - m, H / 2 - m, rS, A.rScreenHinge * straight,
      );
      outer?.draw(
        poly(project(screen, angle, thick)),
        x0, cy - (A.h * kA) / 2, kA,
        (x) => ((x * 0.9) / (2.5 * wOut)) * A.w,
        false,
        shadeOf(
          T.map((t): [number, number] => {
            const px = along(t);
            const wipe = lerp(1, 1 - smooth(0, 1, t), clamp01(2.75 * wOut));
            const blur = clamp01(((px - x0) / kA / A.w / 0.9) * 2.5 * wOut);
            return [px, lerp(MIN_LIGHT, 1, wipe) * blurLight(blur)];
          }),
        ),
      );
      innerLeft?.hide();
    } else {
      outer?.hide();
      innerLeft?.draw(
        poly(project(innerScreen, angle)),
        inX, inY, kB, innerAt, true,
        shadeOf(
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
  };

  // 바뀐 화면이 자리 잡을 때까지는 바뀌기 전 모습 그대로 세워 둔다.
  const start = unfolding ? 0 : Math.PI;
  draw(before, before, start);
  if (!unfolding) {
    // 펼침 한 가지로는 접힘 자리를 모르니, 반쪽이 곧 접힘 크기인 셈으로 세운다.
    const asFolded = { ...before, left: before.left + before.bw / 2, bw: before.bw / 2 };
    draw(asFolded, before, start);
  }
  root.dataset.folding = "true";
  apply();

  const settle = (n: number) => {
    if (done) return;
    if (n > 0) {
      raf = requestAnimationFrame(() => settle(n - 1));
      return;
    }
    const now = liveFrame();
    if (!now) return finish();
    const after = readPose(now);
    build(snapshot(now), after, !unfolding);
    const A = unfolding ? before : after;
    const B = unfolding ? after : before;
    let t0 = 0;
    const tick = (t: number) => {
      if (done) return;
      if (!t0) t0 = t;
      // 임계 감쇠 스프링 — 빨리 벌어지고 끝에서 천천히 자리 잡는다.
      const wt = (SPRING_W * (t - t0)) / 1000;
      const p = t - t0 >= TURN_MS ? 1 : 1 - (1 + wt) * Math.exp(-wt);
      draw(A, B, Math.PI * (unfolding ? p : 1 - p));
      if (p >= 1) return finish();
      raf = requestAnimationFrame(tick);
    };
    draw(A, B, start);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(() => settle(2));
}

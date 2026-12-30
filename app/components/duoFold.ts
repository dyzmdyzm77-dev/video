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
/** 몸체(티타늄 테) 색 — globals.css 의 Duo 목업 색과 같아야 처음·끝이 안 튄다. */
const FRAME_RGB = [227, 217, 200];
const FRAME = `rgb(${FRAME_RGB.join(",")})`;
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
  const shadowRear = div(shadow, `inset:0;background:${FRAME}`);
  const shadowCover = div(shadow, `inset:0;background:${FRAME}`);
  const rearBody = div(stage, `inset:0;background:${FRAME}`);
  const rearFace = div(stage, "inset:0;background:#000");
  const rearSlot = div(stage, "inset:0");
  // 덮개가 고정된 반쪽 위에 드리우는 그림자.
  const rearShade = div(stage, "inset:0");
  // 덮개의 윤곽(두께 포함) — 면을 그 위에 덮으면 남는 띠가 옆면이다.
  const coverSide = div(stage, "inset:0");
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

    // 옆면 — 바깥 끝의 두께. 둥근 금속 테처럼 가운데가 밝다.
    const edgeIn = project([[half, 0]], angle)[0][0];
    const edgeOut = project([[half, 0]], angle, thick)[0][0];
    const lo = Math.min(edgeIn, edgeOut);
    const hi = Math.max(edgeIn, edgeOut, lo + 0.5);
    coverSide.style.clipPath = side;
    coverSide.style.background = `linear-gradient(to right,#8a8273 ${lo.toFixed(1)}px,#fdfaf3 ${lerp(lo, hi, 0.38).toFixed(1)}px,#d2c8b6 ${lerp(lo, hi, 0.7).toFixed(1)}px,#7c7466 ${hi.toFixed(1)}px)`;
    // 테두리는 기울수록 빛을 받아 조금 밝아진다.
    const glow = 0.45 * Math.sin(angle);
    coverBody.style.background = `rgb(${FRAME_RGB.map((c) => Math.round(lerp(c, 255, glow))).join(",")})`;
    coverBody.style.clipPath = poly(project(body, angle, front));
    coverFace.style.clipPath = poly(project(face, angle, front));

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

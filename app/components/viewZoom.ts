"use client";

// ============================================================================
// 캔버스 확대 · 이동 (데스크톱 미리보기 전용)
// ============================================================================
// 목업을 피그마처럼 자유롭게 키우고 옮긴다(사용자 요청 2026-12-31: "초반에는 원래
// 사이즈로 나오다가 확대 축소도 가능하고 스페이스바 눌렀을 때 드래그도 되도록").
// 동작은 사용자가 준 다른 프로토타입의 틀을 그대로 따른다:
//   · 처음엔 100% 로 뜬다. 100% 는 실제 크기의 1.4 배다(아래 BASE_REAL).
//   · ⌘/Ctrl + 휠(트랙패드 핀치) = 커서 자리 기준 확대/축소
//   · 빈 곳에서 휠 = 이동, 스페이스 누른 채 끌기 = 이동
//   · + / - = 화면 가운데 기준 10% 씩, Shift+1 = 맞춤, Shift+0 = 100%
//
// 배율은 DeviceScaler 가 --device-scale 에 곱하고(--view-zoom), 이동은 목업 요소들의
// translate(--view-x · --view-y)로 한다(globals.css). 이동을 --device-left 같은 자리
// 변수에 섞지 않는 이유: 화면은 body 안쪽 여백으로 자리를 잡는데 여백은 음수가 못
// 돼서, 아래·왼쪽으로는 못 끌게 된다.
// ============================================================================

export const VIEW_ZOOM_EVENT = "viewzoomchange";

/** + / - 로 오가는 단계. 10% 씩(10% ~ 200%), 그 밖은 성기게. */
const LEVELS = [
  0.05,
  ...Array.from({ length: 20 }, (_, i) => Math.round((i + 1) * 10) / 100),
  2.5, 3, 4,
];
const MIN = LEVELS[0];
const MAX = LEVELS[LEVELS.length - 1];
/** 맞춤일 때 기기 둘레에 남기는 여유(px) — 위는 칩 줄 · 눈금자 자리다. */
const FIT_PAD_X = 48;
const FIT_PAD_Y = 96;

/**
 * 100% 의 기준 — **실제 크기의 1.4 배**다. 처음엔 이 크기(100%)로 뜬다.
 *
 * 실제 크기를 100% 로 두고 "트라이폴드가 캔버스의 80% 를 채우는 배율"로 열었더니
 * 큰 모니터에서 150% 안팎으로 떴다. 사용자가 줄여 보고 고른 크기가 그때 표시로
 * 140% 였고, 그 크기를 100% 로 부르기로 했다(사용자 지정 2026-12-31: "트라이폴드
 * 140% 기준으로 잡으면 좋겠는데", "근데 왜 140%야? 그걸 100%로 잡아").
 * 배율이 기기마다 같으니 기기끼리의 크기 비율은 실물 그대로다.
 *
 * 다만 창이 작아 그 크기의 트라이폴드가 캔버스의 BASE_FILL_MAX 를 넘으면 거기서
 * 멈춘다 — 안 그러면 노트북 창에선 가장 큰 기기가 창 밖으로 나간 채로 열린다.
 * 셈은 DeviceScaler 가 한다(모니터 밀도를 거기서 안다) — 여기엔 값만 둔다.
 */
export const BASE_REAL = 1.4;
export const BASE_FILL_MAX = 0.8;

const view = { z: 1, x: 0, y: 0 };
export const readViewZoom = () => view.z;

let idle = 0;
/** 바뀐 값을 문서 루트에 싣고 알린다. 움직이는 동안은 목업의 전환(0.22s)을 끈다 —
 *  켜 두면 휠을 굴릴 때마다 목업이 한 박자 늦게 따라온다. */
function commit() {
  const root = document.documentElement;
  root.dataset.zooming = "true";
  root.style.setProperty("--view-zoom", String(view.z));
  root.style.setProperty("--view-x", `${Math.round(view.x)}px`);
  root.style.setProperty("--view-y", `${Math.round(view.y)}px`);
  window.dispatchEvent(new Event(VIEW_ZOOM_EVENT));
  clearTimeout(idle);
  idle = window.setTimeout(() => delete root.dataset.zooming, 160);
}

/** 화면에 서 있는 기기들(시안 + 비교 자리)을 감싸는 네모. 없으면 null. */
function bounds(): DOMRect | null {
  let box: [number, number, number, number] | null = null;
  document
    .querySelectorAll<HTMLElement>(".device-frame, .asis-frame")
    .forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      box = box
        ? [
            Math.min(box[0], r.left),
            Math.min(box[1], r.top),
            Math.max(box[2], r.right),
            Math.max(box[3], r.bottom),
          ]
        : [r.left, r.top, r.right, r.bottom];
    });
  if (!box) return null;
  const [l, t, r, b] = box as [number, number, number, number];
  return new DOMRect(l, t, r - l, b - t);
}

/** 캔버스(왼쪽 패널을 뺀 자리). */
function canvas() {
  const panel =
    parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--panel-w"),
    ) || 0;
  return {
    left: panel,
    width: window.innerWidth - panel,
    height: window.innerHeight,
    cx: panel + (window.innerWidth - panel) / 2,
    cy: window.innerHeight / 2,
  };
}

/**
 * (px, py) 자리를 붙든 채 배율을 to 로 바꾼다.
 * 배율이 바뀌면 기기가 어디를 중심으로 커지는지는 배치마다 다르다(한 대 · 비교 ·
 * 가로). 그걸 식으로 따라가지 않고, **바꾸기 전후의 자리를 재서** 그 점이 제자리에
 * 오도록 이동값을 고친다.
 */
export function zoomAt(px: number, py: number, to: number) {
  const z = Math.min(MAX, Math.max(MIN, to));
  if (Math.abs(z - view.z) < 1e-4) return;
  const before = bounds();
  view.z = z;
  commit();
  const after = before && bounds();
  if (before && after && before.width && before.height) {
    const u = (px - before.left) / before.width;
    const v = (py - before.top) / before.height;
    view.x += px - (after.left + u * after.width);
    view.y += py - (after.top + v * after.height);
    commit();
  }
}

/** 휠 한 번의 배율 — 트랙패드 핀치는 조금씩, 마우스 휠 한 칸은 최대 1.5 배. */
export function wheelFactor(deltaY: number, lineMode: boolean) {
  const d = Math.max(-40, Math.min(40, deltaY * (lineMode ? 16 : 1)));
  return Math.exp(-d * 0.01);
}

export function zoomBy(px: number, py: number, factor: number) {
  zoomAt(px, py, view.z * factor);
}

/** + / - — 화면 가운데 기준으로 한 단계. */
export function zoomStep(dir: 1 | -1) {
  const c = canvas();
  // 39.6% → 40% 처럼 표시가 안 바뀌는 단계는 건너뛴다.
  const to =
    dir > 0
      ? LEVELS.find((l) => l > view.z * 1.02)
      : [...LEVELS].reverse().find((l) => l < view.z * 0.98);
  if (to) zoomAt(c.cx, c.cy, to);
}

export function panBy(dx: number, dy: number) {
  view.x += dx;
  view.y += dy;
  commit();
}

/** 100% — 처음 크기, 제자리. */
export function zoomReset() {
  view.z = 1;
  view.x = 0;
  view.y = 0;
  commit();
}

/** 맞춤 — 서 있는 기기가 전부 캔버스에 들어오는 가장 큰 배율, 제자리. */
export function zoomFit() {
  view.x = 0;
  view.y = 0;
  commit();
  const box = bounds();
  if (!box) return;
  const c = canvas();
  const fit = Math.min(
    (c.width - FIT_PAD_X * 2) / (box.width / view.z),
    (c.height - FIT_PAD_Y * 2) / (box.height / view.z),
  );
  view.z = Math.min(MAX, Math.max(MIN, fit));
  commit();
}

/** 지금 배율을 구독한다(왼쪽 패널의 % 표시). */
export function subscribeViewZoom(cb: () => void) {
  window.addEventListener(VIEW_ZOOM_EVENT, cb);
  return () => window.removeEventListener(VIEW_ZOOM_EVENT, cb);
}

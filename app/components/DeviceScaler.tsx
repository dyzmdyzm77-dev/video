"use client";

import { useEffect } from "react";
import { detectPxPerMm } from "./displayDensity";
import {
  START_FILL,
  VIEW_ZOOM_EVENT,
  isAutoZoom,
  readViewZoom,
  setAutoZoom,
} from "./viewZoom";

// 데스크톱 폰 목업/프레임의 배율(--device-scale)과 자리(--device-left ·
// --device-bottom-pad)를 계산해 문서 루트에 설정한다. 배율은 '실제 크기 × 확대'다
// (아래 apply). 기준 크기는 선택된 디바이스(--device-w/--device-h) + 사방 여백
// (목업이 앱보다 사방 margin 만큼 큼). 창·디바이스·확대가 바뀌면 재계산한다.
// (transform: scale 은 데스크톱 미디어쿼리에서만 적용되므로 모바일엔 영향 없음)

// 비교하기(As Is 나란히) 시 이웃한 두 기기 바깥(베젤) 사이 간격(px).
// CSS 의 .asis-frame left 계산과 반드시 같은 값을 써야 한다.
const COMPARE_GAP = 50;

// 지금 화면에 서는 기기 대수 — 오른쪽(시안) 1 + 왼쪽 비교 자리(0~2).
// 비교하기가 꺼져 있으면 1. data-compare-slots 는 DesktopVariantNav 가 싣는다.
function paneCount(root: HTMLElement) {
  if (root.dataset.compare !== "true") return 1;
  const n = Number(root.dataset.compareSlots);
  return (Number.isInteger(n) && n >= 1 ? n : 1) + 1;
}

// 지금 서 있는 기기들의 크기(화면 px)와 베젤 여백. [0] = 오른쪽 시안,
// 그다음이 왼쪽 비교 자리 1·2 다.
//
// 자리마다 해상도를 따로 고를 수 있으므로(compareSize.ts) '한 대 크기 × 대수'로
// 묶어 계산하면 안 된다 — 폴드 펼침 옆에 360 을 세우면 덩어리 폭이 실제와 달라져
// 가운데 정렬이 어긋나고 한쪽이 창 밖으로 밀린다. --dev{n}-* 은 CSS 가
// '자리 값 → 없으면 시안 값' 으로 풀어 두므로 여기선 그대로 읽으면 된다.
// rel = 이 자리 기기의 배율 / 시안 배율. 기기마다 1 CSS px 의 물리 길이가
// 달라서(폴드 접힘 0.1651 vs S26 0.1855mm/dp) 같은 배율로 그리면 물리 크기가
// 어긋난다(사용자 지적 2026-09-04: "비교하기도 결국은 디바이스 사이즈 기준으로
// 봐야지"). 밀도를 모르는 자리(제너릭 폭)는 1 — 예전 그대로 시안과 같은 배율.
// '실제 사이즈' 모드가 아니어도 쓴다: 그 모드는 절대 크기를 맞추는 것이고,
// 이 값은 자리끼리의 상대 크기라 늘 맞아야 한다.
type Pane = { w: number; h: number; m: number; rel: number };
function panes(
  root: HTMLElement,
  cs: CSSStyleDeclaration,
  w: number,
  h: number,
  margin: number,
): Pane[] {
  const n = paneCount(root);
  const list: Pane[] = [{ w, h, m: margin, rel: 1 }];
  const num = (name: string, fallback: number) => {
    const v = parseFloat(cs.getPropertyValue(name));
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  const mainMmDp = parseFloat(cs.getPropertyValue("--device-mm-per-dp")) || 0;
  for (let slot = 1; slot < n; slot++) {
    const slotMmDp = parseFloat(cs.getPropertyValue(`--slot${slot}-mmdp`)) || 0;
    const rel = mainMmDp > 0 && slotMmDp > 0 ? slotMmDp / mainMmDp : 1;
    // CSS 가 자리 배율(--dev{n}-scale)을 만들 때 쓴다.
    root.style.setProperty(`--slot${slot}-rel`, String(rel));
    list.push({
      w: num(`--dev${slot}-w`, w),
      h: num(`--dev${slot}-h`, h),
      m: num(`--dev${slot}-m`, margin),
      rel,
    });
  }
  return list;
}
// 실제 크기 환산용 상수 — 실기기 치수가 없는 폭(제너릭 · 직접 입력 · 드래그)에 쓴다.
// 기기 쪽: 폭 구간별 기준 실기기의 목업 윤곽(dp + 2·margin) ↔ 몸체 물리 폭(mm).
//   360~ = Galaxy S26(70.5mm), 750~ = Z Fold 7 펼침(143.2mm),
//   1080 = Z TriFold 펼침(214.1mm).
// 구간 안에서는 기준 기기의 밀도를 그대로 쓴다(= 기기를 옆으로만 늘린 것으로
// 취급). 그래서 드래그로 폭을 바꿔도 세로 물리 크기는 구간 내에서 일정하고,
// 다음 구간(1080 등)에 도달하는 순간에만 그 기기 기준으로 전환된다.
// 모니터 쪽: 접속하면 자동 추정한다(displayDensity — Apple 노트북은 패널 비율로
// 모델을 식별해 정확, 그 외는 표준 96dpi 근사).
const PHYS_ANCHORS = [
  { min: 360, outerDp: 380, mm: 70.5 },
  { min: 750, outerDp: 770, mm: 143.2 },
  { min: 1080, outerDp: 1140, mm: 214.1 },
];

// Z TriFold 펼침 몸체 세로(mm) — 처음 배율을 잡는 기준(viewZoom 의 START_FILL).
const TRIFOLD_MM_H = 159.2;

// 현재 폭이 속한 구간의 기준 기기 앵커.
function anchorFor(dp: number) {
  let a = PHYS_ANCHORS[0];
  for (const p of PHYS_ANCHORS) if (dp >= p.min) a = p;
  return a;
}

export default function DeviceScaler() {
  useEffect(() => {
    const apply = () => {
      const root = document.documentElement;
      const cs = getComputedStyle(root);
      // 선택된 디바이스 크기(px). 미설정 시 기본 폰(360×780).
      // 가로 모드에서는 --device-w/h 가 눕힌 값이라 배율·왼쪽 앵커가 새로 계산돼
      // 프레임이 회전하면서 크기와 자리까지 같이 변한다. 그래서 회전 중·가로일
      // 때는 회전 기준인 세로 크기(--device-rot-w/h)로 계산한다 — 배율도 왼쪽
      // 앵커도 세로일 때 값 그대로라 "세로에 있던 그 자리"가 유지된다.
      // 비교하기는 예외다. 두 대를 나란히 놓는데 가로가 되면 한 쌍의 폭이 배로
      // 늘어, 세로 기준 배율·앵커를 그대로 쓰면 As Is 가 창 왼쪽으로 밀려난다.
      // 그래서 비교하기일 때는 지금 크기(눕힌 값)로 다시 계산해 둘 다 창 안에
      // 들어오게 한다 — '제자리 회전'은 기기 한 대만 볼 때의 규칙이다.
      const rotating =
        root.dataset.compare !== "true" &&
        (root.dataset.rotate === "true" ||
          root.dataset.landscape === "true");
      const w =
        parseFloat(
          cs.getPropertyValue(rotating ? "--device-rot-w" : "--device-w"),
        ) || 360;
      const h =
        parseFloat(
          cs.getPropertyValue(rotating ? "--device-rot-h" : "--device-h"),
        ) || 780;
      // 베젤 사방 여백(--device-margin, 기본 10px). 목업/프레임은 화면보다 2·margin 큼.
      const margin = parseFloat(cs.getPropertyValue("--device-margin")) || 10;
      // 왼쪽 패널 폭을 뺀 가용 폭 기준으로 맞춘다(패널과 겹치지 않게).
      const panel = parseFloat(cs.getPropertyValue("--panel-w")) || 0;
      // 가로 자리(--device-left = 시안 '화면'의 왼쪽 x)를 정한다.
      const setAnchor = (curScale: number) => {
        // 비교하기: As Is + 시안을 '한 쌍'으로 묶어 패널 오른쪽 영역 가운데에 놓는다.
        // 두 기기의 바깥(베젤) 사이 간격이 정확히 COMPARE_GAP 이 되도록 계산한다.
        // As Is 는 시안과 같은 크기라 바깥 폭도 동일하다.
        if (root.dataset.compare === "true") {
          // 왼쪽 비교 기기는 하나일 수도, 둘일 수도 있다(2개/3개 비교). 자리마다
          // 크기가 다를 수 있으니 '한 덩어리' 폭은 각 기기 바깥 폭을 다 더하고
          // 사이 간격을 얹어 구한다.
          const boxes = panes(root, cs, w, h, margin);
          const outers = boxes.map((b) => (b.w + b.m * 2) * curScale * b.rel);
          const gaps = COMPARE_GAP * (outers.length - 1);
          const groupW = outers.reduce((a, b) => a + b, 0) + gaps;
          const groupLeft = Math.max(
            panel + 16,
            panel + (window.innerWidth - panel - groupW) / 2,
          );
          // --device-left 는 시안(맨 오른쪽) '화면' 왼쪽 = 덩어리 왼쪽 + 왼쪽
          // 기기들 폭 + 그 사이 간격들 + 자기 베젤(margin·scale).
          const leftPart =
            outers.slice(1).reduce((a, b) => a + b, 0) + gaps;
          const anchor = groupLeft + leftPart + margin * curScale;
          root.style.setProperty("--device-left", `${Math.round(anchor)}px`);
          return;
        }
        // 기기를 '패널 오른쪽 영역 가로 정중앙'에 놓는다. --device-left 는 화면
        // 왼쪽이므로 그 중심에서 화면 폭의 절반을 뺀 값이다.
        //
        // 예전엔 모든 프리셋이 공유하는 고정 왼쪽 앵커(Z TriFold 가 가운데 왔을 때의
        // 화면 왼쪽 x)를 썼다. 프리셋을 바꿔도 왼쪽이 안 움직이게 하려던 것인데,
        // 회전과 맞지 않았다 — 세로 폭 360 이 가로에선 780 이 되면서 좌우로 반씩
        // 퍼지면 왼쪽이 좌측 패널 밑으로 깔렸다. 회전을 '제자리 회전'(세로·가로
        // 중심 동일)으로 두기로 해서(사용자 결정), 그 중심을 애초에 안 깔릴 자리 =
        // 가용 영역 가운데로 잡는다. 대신 프리셋을 바꾸면 좌우로 같이 움직인다.
        //
        // w 는 위에서 회전 기준(세로) 크기로 읽으므로 세로·가로가 같은 중심을 낸다.
        const centerX = panel + (window.innerWidth - panel) / 2;
        let anchor = centerX - (w * curScale) / 2;
        // 창이 좁아 가운데로도 안 들어가면 최소한 베젤이 패널 밑으로는 안 들어가게.
        anchor = Math.max(panel + 16 + margin * curScale, anchor);
        root.style.setProperty("--device-left", `${Math.round(anchor)}px`);
      };
      // 배율 = 실제 크기 × 확대(--view-zoom). 창 크기에 맞춰 줄이지 않는다 — 100% 일 때
      // 모니터 위에서 실기기와 같은 물리 크기로 보이고, 기기끼리의 크기 비율도 실물
      // 그대로다(사용자 지정 2026-12-31: "각 디바이스 실제 사이즈 비율로 다 맞춰주고,
      // 안의 뷰포트는 디바이스별로", "초반에는 원래 사이즈로 나오다가 확대 축소도"). 처음 배율만 예외다(아래 auto).
      // 예전엔 가장 큰 기기(트라이폴드)가 창에 들어오게 줄여 그리는 '자동 맞춤'이
      // 기본이고 실제 크기는 따로 켜는 모드였다. 지금은 맞춤이 확대의 한 값이다
      // (viewZoom.ts 의 zoomFit).
      //
      // 밀도(1dp 가 몇 mm 인가)는 프리셋에 실기기 치수가 적혀 있으면 그걸 쓴다
      // (devicePresets 의 mm → DesktopVariantNav 가 --device-mm-per-dp 로 넘긴다).
      // 화면 밀도는 기기마다 달라서 — 폴드 8 은 접힘 752 · 펼침 704 로 CSS 높이가
      // 다른데 몸체 높이는 같다 — 한 밀도로 환산하면 접었을 때와 폈을 때 크기가
      // 달라 보인다(사용자 지적 2026-12-31: "접었다 펼쳤다 사이즈가 왜 다른 거야").
      // 폭 구간표는 치수가 없는 폭(제너릭 · 직접 입력 · 드래그)의 근사다.
      const cssPxPerMm = detectPxPerMm().pxPerMm;
      const mmPerDp =
        parseFloat(cs.getPropertyValue("--device-mm-per-dp")) || 0;
      const a = anchorFor(w);
      const real = mmPerDp
        ? mmPerDp * cssPxPerMm
        : (a.mm * cssPxPerMm) / a.outerDp;
      // 처음 배율 — 트라이폴드 몸체(펼침 214.1×159.2mm)가 캔버스 가로·세로의
      // START_FILL 안에 들어오는 가장 큰 값. 손으로 확대하기 전까지만 따라간다.
      if (isAutoZoom()) {
        const big = PHYS_ANCHORS[PHYS_ANCHORS.length - 1];
        setAutoZoom(
          Math.min(
            ((window.innerWidth - panel) * START_FILL) / (big.mm * cssPxPerMm),
            (window.innerHeight * START_FILL) / (TRIFOLD_MM_H * cssPxPerMm),
          ),
        );
      }
      const zoom = readViewZoom();
      const scale = real * zoom;
      root.style.setProperty("--device-scale", String(scale));
      // 치수 눈금자(DeviceResizer)가 mm 라벨로 쓰도록 몸체 폭을 노출한다(확대와 무관).
      root.style.setProperty(
        "--device-phys-mm",
        String(((w + margin * 2) * real) / cssPxPerMm),
      );
      // 세로 자리 — 남은 영역 세로 정중앙. 창보다 크면 아래가 16 에서 멈추고 위로
      // 넘친다(body padding 은 음수가 못 된다). 넘친 쪽은 끌어서 본다.
      const outerH = (h + margin * 2) * scale;
      const pad = Math.max(16, (window.innerHeight - outerH) / 2);
      root.style.setProperty("--device-bottom-pad", `${Math.round(pad)}px`);
      // 가로 자리 — 한 대면 가운데, 비교하기면 나란히 선 덩어리가 가운데(위 setAnchor).
      setAnchor(scale);
    };
    // 드래그로 폭을 바꾸면 폭 구간에 따라 물리 배율이 달라지므로 실시간 갱신한다.
    const onDragResize = () => apply();
    apply();
    window.addEventListener("resize", apply);
    window.addEventListener("devicechange", apply);
    window.addEventListener("comparechange", apply);
    window.addEventListener("deviceresize", onDragResize);
    window.addEventListener(VIEW_ZOOM_EVENT, apply);
    return () => {
      window.removeEventListener(VIEW_ZOOM_EVENT, apply);
      window.removeEventListener("resize", apply);
      window.removeEventListener("devicechange", apply);
      window.removeEventListener("comparechange", apply);
      window.removeEventListener("deviceresize", onDragResize);
    };
  }, []);
  return null;
}

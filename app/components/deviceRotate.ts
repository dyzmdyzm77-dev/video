"use client";

import { useEffect, useState } from "react";
import { readCssRotated, readForcedPortrait } from "./useDeviceWidth";

// ============================================================================
// 화면 전환(회전) 요청 — 딤 안의 회전 버튼 → 좌측 패널의 '왼쪽으로 회전'
// ============================================================================
// 실기기에서는 OS 가 회전을 처리하지만 이 프로토타입은 목업 프레임이라 돌 곳이
// 없다. 그래서 안들의 딤 회전 버튼은 좌측 패널(DesktopVariantNav)의 '왼쪽으로
// 회전' 토글을 그대로 누른 것과 같게 만든다 — 회전 연출(각도 트랜지션·배치
// 스위치)은 그 한 곳에만 두고, 여기서는 '눌렀다'는 사실만 이벤트로 보낸다.
//
// 안이 좌측 패널을 직접 import 하면 방향이 거꾸로다(패널은 데스크톱 전용 껍데기,
// 안은 그 안에 들어가는 내용물). 그래서 eventThumbs 와 같은 window 이벤트 방식.
// ============================================================================

export const DEVICE_ROTATE_EVENT = "devicerotaterequest";

// 가로로 갈 때 전체화면(requestFullscreen)을 부르지 않는다 — 한 번 해 봤다가
// 뺐다(사용자 결정). 안드로이드 크롬은 전체화면에 들어가면 "아래로 내린 후
// 뒤로가기를 누르세요" 안내를 반드시 띄운다. 갇히지 않게 브라우저가 강제하는
// 것이라 웹 페이지에서 끌 방법이 없고, UT 중에 그 토스트가 뜨는 게 브라우저
// 주소창이 남는 것보다 방해된다고 봤다.
// (아이폰 사파리는 애초에 requestFullscreen 이 없어 해도 아무 일도 안 났다.
//  거기서 사파리 UI 를 걷는 방법은 '홈 화면에 추가'(standalone) 뿐이다.)

// 상단 바(아이폰 상태바 영역 / 안드로이드 상태바)의 색을 화면 상태에 맞춘다.
//
// 확대·가로 = 검은 영상 화면 → 검정. 세로 보통 화면 → 흰색(사용자 지정:
// "12px 흰색을 넣을 게 아니라 상태바 색을 바꿔야지").
//
// 아이폰 사파리는 theme-color 를 무시한다(실기기 진단으로 확인 — 검은 판으로
// 화면을 덮어도, meta 를 노드째 갈아 끼워도 상태바가 꿈쩍 안 했다). 하지만
// 사용자는 '홈 화면에 추가'(standalone)로 쓰고, 홈화면 앱은 이 값을 상태바
// 배경에 쓴다. html 배경도 같이 맞춘다 — body(100svh) 바깥은 캔버스(html
// 배경)가 칠한다. 데스크톱 미리보기는 목업 배경이 따로 있으니 안 건드린다.
let barLandscape = false;
let barDimmed = false;

/** 바텀시트가 떠 있는 동안 상태바 쪽도 딤 색으로(실제 Duo). iOS 의 오른쪽 띠엔 딤을
 *  못 그리지만 띠를 페이지 배경색으로 칠해 주므로, 흰 바탕에 검정 50% 딤을 얹은 색을
 *  배경에 준다(사용자 지정 2026-12-31: "그쪽도 딤처리 되면 좋겠는데, 지금 상태바 쪽은
 *  딤도 안되고"). 실기기에서 실제로 어두워지는지는 아직 확인 전이다. */
export function setBarDimmed(on: boolean) {
  if (barDimmed === on) return;
  barDimmed = on;
  setBarColor(barLandscape);
}

export function setBarColor(landscape?: boolean) {
  barLandscape = !!landscape;
  if (typeof document === "undefined") return;
  // 상태바 색을 상태에 맞춘다(사용자 지정: "12px 흰색을 넣을 게 아니라 상태바
  // 색을 바꿔야지"). 확대·가로(검은 영상 화면)는 검정, 세로 보통 화면은 흰색.
  // 사파리는 theme-color 를 무시하지만 홈화면 앱은 이 값을 상태바에 쓴다 —
  // 사용자는 홈화면 추가로 쓰고 있다.
  const color = landscape ? "#000000" : barDimmed ? "#808080" : "#ffffff";
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.content = color;
  const desktop =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (!desktop) document.documentElement.style.backgroundColor = color;
}

/** 딤의 회전 버튼에서 호출. 좌측 패널이 받아서 회전 토글을 뒤집는다.
 *
 *  '사용자가 누른 회전'에만 쓴다 — 확대·축소 버튼과 좌측 패널의 회전 토글.
 *  폰을 실제로 눕힌 것은 여기로 오지 않는다. 그건 CSS 미디어쿼리가 알아서
 *  가른다(globals.css). 한때 여기로 되감기를 보냈다가 물리 회전 한 번에 두 번
 *  나가서 도로 돌아갔다 — 회전을 JS 로 상쇄하려 들지 말 것. */
export function requestDeviceRotate(to?: boolean) {
  // 회전 연출(0.35s)은 '누른 회전'일 때만 켠다. 폰을 눕혀서 CSS 회전이 붙거나
  // 떨어지는 건 OS 회전을 상쇄하는 것뿐이라, 거기에 트랜지션이 걸리면 화면이
  // 한 번 더 도는 것으로 보인다(사용자 지적). 그건 즉시 끝나야 한다.
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.dataset.rotateAnim = "true";
    if (rotateAnimTimer !== null) clearTimeout(rotateAnimTimer);
    rotateAnimTimer = setTimeout(() => {
      rotateAnimTimer = null;
      root.dataset.rotateAnim = "false";
    }, ROTATE_ANIM_MS + 60);
  }
  // 목표값을 실어 보낸다. 받는 쪽이 '뒤집기'만 하면 신호를 한 번 놓치거나 두 번
  // 받는 순간 방향이 영영 반대로 굴러간다 — 실제로 그랬다(사용자 지적: "가로로
  // 돌려졌을 때 축소버튼 누르면 세로로 돌아와야지. 왜 그 가로 상태에서 축소되냐?").
  // to 를 주면 '그 값으로 맞춰라', 안 주면 예전처럼 뒤집는다(좌측 패널의 회전 토글).
  window.dispatchEvent(
    new CustomEvent(DEVICE_ROTATE_EVENT, { detail: { to } }),
  );
}

/** 회전 연출 길이(ms). globals.css 의 트랜지션·DesktopVariantNav 의 단계 타이머와
 *  같은 값이어야 한다 — 셋이 어긋나면 중간 상태가 보인다. */
const ROTATE_ANIM_MS = 350;
let rotateAnimTimer: ReturnType<typeof setTimeout> | null = null;

// ── 가로 모드 상태 ──────────────────────────────────────────────────────────
// 회전은 '프레임을 눕히는 연출'이 아니라 기기 크기(--device-w/h)를 맞바꾸는 것으로
// 동작한다. 눕히기만 하면 안의 콘텐츠까지 같이 누워 글자를 옆으로 읽어야 했다.
// 크기를 맞바꾸면 앱이 가로 폭 기준으로 다시 배치되므로 콘텐츠가 똑바로 선다.
export const LANDSCAPE_EVENT = "devicelandscapechange";

export function readDeviceLandscape(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.landscape === "true";
}

/** 가로 모드 여부를 구독한다. SSR·첫 렌더는 세로(false)로 맞춰 하이드레이션 불일치를 막는다. */
export function useDeviceLandscape(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(readDeviceLandscape());
    sync();
    window.addEventListener(LANDSCAPE_EVENT, sync);
    return () => window.removeEventListener(LANDSCAPE_EVENT, sync);
  }, []);
  return on;
}

// ── 포인터 좌표축 보정 ──────────────────────────────────────────────────────
// 실기기 가로는 '화면이 돌아간' 게 아니라 콘텐츠를 CSS 로 90° 돌린 것이다
// (globals.css 의 터치 전용 규칙). 포인터 이벤트의 clientX/clientY 는 변환과
// 무관한 화면 좌표라, 콘텐츠 기준으로 보면 x·y 가 맞바뀐 상태가 된다.
//
// rotate(90deg) 는 콘텐츠의 로컬 (1,0)[오른쪽] 을 화면 (0,1)[아래] 로 보낸다.
// 그래서 콘텐츠 기준 가로 이동량 = 화면 세로 이동량(부호까지 그대로)이다.
// 시간바처럼 '가로로 끄는' UI 는 이때 clientY 를 읽어야 한다 — 안 그러면
// 손가락을 가로로 움직여도 clientX 가 거의 안 변해서 아무 반응이 없다.
//
// 데스크톱 목업은 각도를 0 으로 되돌리고 크기만 맞바꾸므로 콘텐츠가 똑바로
// 서 있다 — 거기선 보정하면 안 된다. 그래서 '터치 && 가로' 일 때만 참이다.
export function useRotatedInput(): boolean {
  const landscape = useDeviceLandscape();
  const [rotated, setRotated] = useState(false);
  useEffect(() => {
    // '가로 플래그'가 아니라 'CSS 회전이 실제로 걸렸나'를 본다 — 폰을 눕히면
    // 플래그는 켜진 채로 두고 회전만 푸는 배치라(globals.css 의 방향 미디어쿼리),
    // 플래그만 보면 눕힌 폰에서 좌표를 괜히 맞바꾼다.
    // 축소 후 강제 세로도 콘텐츠가 화면과 90° 어긋난 상태라 같은 보정 대상이다.
    const sync = () => setRotated(readCssRotated() || readForcedPortrait());
    sync();
    const evts = ["resize", "orientationchange", LANDSCAPE_EVENT];
    evts.forEach((e) => window.addEventListener(e, sync));
    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(hover: hover) and (pointer: fine)")
        : null;
    // 마운트 때 한 번만 재면 안 된다 — 데스크톱 미리보기에서 개발자도구로 기기를
    // 바꾸거나, 마우스가 붙었다 떨어지는 환경에서 판정이 굳는다. 변화도 구독한다.
    mq?.addEventListener("change", sync);
    return () => {
      evts.forEach((e) => window.removeEventListener(e, sync));
      mq?.removeEventListener("change", sync);
    };
  }, [landscape]);
  // 데스크톱 목업은 각도를 0 으로 되돌리고 크기만 맞바꾸므로 콘텐츠가 똑바로
  // 서 있다 — 거기선 보정하면 안 된다.
  const desktop =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  return rotated && !desktop;
}

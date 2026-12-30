"use client";

import { isRealDuo } from "./sideRail";
import { useEffect, useState } from "react";
import {
  LANDSCAPE_EVENT,
  readDeviceLandscape,
  requestDeviceRotate,
  setBarColor,
} from "./deviceRotate";
import {
  readDeviceHeight,
  readDeviceWide,
  readDeviceWidth,
} from "./useDeviceWidth";
import type { DeviceScope } from "./deviceScope";

// ============================================================================
// 몰입 모드 — 영상만 화면을 꽉 채우기
// ============================================================================
// 딤의 확대 버튼(zoom_in)이 켜고 끈다. 켜지면 상태바·헤더·하단 탭바·안드로이드
// 내비를 다 걷고 영상 화면 하나만 남긴다 — 화면(app-safe-frame) 전체를 영상이
// 쓴다. 레이아웃은 가로 모드와 같은 것을 쓴다(LandscapeVideo): 장소명은 왼쪽
// 위, 실시간/녹화 칩 + 시각은 위 가운데, 플레이어·시간바는 아래. "가로 전환
// 때처럼 위치는 동일하게"가 요구사항이라 화면을 새로 만들지 않고 그대로 쓴다.
//
// 회전(가로)과는 다른 개념이다. 가로는 기기를 눕히는 것이고, 몰입은 지금
// 방향 그대로 영상만 키우는 것이다. 그래서 상태를 따로 둔다 — 다만 두 상태
// 모두 같은 '영상만' 화면을 그리므로, 안들은 (landscape || immersive) 로 분기한다.
//
// 전달 방식은 eventThumbs·deviceRotate 와 같다: 문서 루트의 data 속성에 쓰고
// 이벤트를 쏜다. 버튼은 공용 딤(GridSelectionOverlay)에 있어 안의 상태를 직접
// 못 건드리기 때문이다.
//
// 앱이 그리는 것(헤더·목록·탭바·가짜 시스템 바)에 더해, 실기기의 브라우저
// 주소창과 OS 바도 전체화면 API 로 같이 걷는다 — 아래 syncFullscreen 주석 참고.
// ============================================================================

// 확대할 때는 전체화면 API 로 브라우저 주소창과 OS 바까지 걷는다.
//
// 한 번 뺐다가 되돌렸다. 뺀 이유는 "아래로 내린 후 뒤로가기를 누르세요" 안내와
// '한 번 더 도는 회전' 이었는데, 회전 쪽 원인은 따로 잡혔다 — 실기기 확대가
// 이제 앱을 CSS 로 돌리지 않으므로(toggleImmersive), 전체화면 때문에 뷰포트가
// 바뀌어도 방향 전환으로 읽힐 일이 없다. 남는 건 안드로이드 크롬의 안내 토스트
// 하나뿐이고, 그건 사용자가 갇히지 않게 브라우저가 강제하는 것이라 웹에서 끌
// 방법이 없다. OS 바가 남는 것보다는 낫다는 판단(사용자 지적: "여전히
// 안드로이드바랑 상태바 다 보이는데, 아까는 없었는데").
//
// 안내 없이 바까지 없애려면 '홈 화면에 추가'로 설치해 열면 된다 — manifest 가
// display:"fullscreen" 이다(manifest.ts).
//
// 플랫폼별:
//   · Android Chrome — 주소창·상태바·내비바가 다 사라진다(안내 토스트 1회).
//   · iPhone Safari  — requestFullscreen 이 없다(video 전용). 아무 일도 안 난다.
//                      거기서 사파리 UI 를 걷는 건 '홈 화면에 추가'뿐이다.
//   · 데스크톱 미리보기 — 목업이라 전체화면이면 좌측 패널까지 커진다. 건너뛴다.
/** 전체화면을 늘 켜 두는 기기인가 — 실제 iPhone Duo 의 홈 화면 앱.
 *  Duo 는 iOS 가 오른쪽 띠(시계·와이파이)를 떼어 가 웹이 거기 못 그리는데, 전체화면에선
 *  그 띠가 사라진다(사용자 실기기 2026-12-30: "확대하면 사라져"). 그래서 평소 화면도
 *  전체화면으로 둬 탭이 그 자리에 서게 한다. */
export function keepFullscreen(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (typeof window.matchMedia !== "function") return false;
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) return false;
  const installed =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!installed) return false;
  if (typeof document.documentElement.requestFullscreen !== "function") return false;
  return isRealDuo();
}

function syncFullscreen(on: boolean): Promise<unknown> {
  if (typeof document === "undefined") return Promise.resolve();
  const desktop =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (desktop) return Promise.resolve();
  try {
    if (!on) {
      // Duo 홈 화면 앱은 전체화면을 안 푼다 — 늘 전체화면이다(DuoFullscreen 참고).
      if (keepFullscreen()) return Promise.resolve();
      if (document.fullscreenElement) document.exitFullscreen?.()?.catch(() => {});
      return Promise.resolve();
    }
    // 세로에서는 안드로이드 바가 계속 보이고(매니페스트 standalone), 가로·확대에서만
    // 걷는다(사용자 지정 2026-08-18: "안드로이드바가 계속 있어야지. 세로일떄는",
    // "가로로 돌릴때만 없애는거지"). 그 '걷기'를 여기서 한다.
    //
    // 설치본에서만 부른다. 브라우저 탭에서 전체화면을 잡으면 크롬이 "아래로 내려
    // 나가기" 안내를 강제로 띄운다 — 사용자가 갇히지 않게 브라우저가 넣는 것이라
    // 웹에서 끌 수 없다. 설치본에는 그 안내가 없다.
    //
    // 아이폰 사파리는 요소 전체화면 API 자체가 없어 아무 일도 안 난다(상태바는
    // 계속 투명하게 얹힌다 — 그쪽은 원래 그렇게 맞춰 뒀다).
    //
    // 사용자 조작 안에서만 허용되는 API 라, 버튼(toggleImmersive)에서 부른 건
    // 통과하고 회전으로 저절로 켜진 경우엔 거부된다 — 거부돼도 조용히 지나간다.
    const installed =
      typeof window.matchMedia === "function" &&
      (window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches);
    const el = document.documentElement;
    if (installed && typeof el.requestFullscreen === "function") {
      return el.requestFullscreen().catch(() => {});
    }
  } catch {}
  return Promise.resolve();
}

// ── 확대 중에는 방향을 잠근다 ────────────────────────────────────────────
// 확대는 '지금 보이는 이 화면'을 그대로 크게 보는 것이다. 그 상태에서 폰을
// 눕혔다고 화면이 다시 돌면 안 된다 — 세로에서 확대를 눌러 가로가 된 경우가
// 특히 그렇다. 앱이 CSS 로 90° 돌려 만든 가짜 가로라, 폰까지 눕으면 두 회전이
// 겹친다(사용자 지정: "세로에서 확대모드 눌렀는데 가로로 전환되는 상황의
// 경우는, 디바이스 눕혀도 고정이야 그냥").
//
// 그래서 OS 방향 자체를 잠근다. 잠기면 눕혀도 뷰포트가 안 바뀌므로 resize·
// orientationchange 가 아예 안 오고, 앱은 손댈 것도 없이 그냥 고정이다.
//
// 앱이 CSS 로 눕힌 확대라면 잠글 방향은 '세로'다 — 기기가 세로로 있어야
// 그 CSS 회전이 똑바로 선 가로로 보인다. 안 눕힌 확대(이미 가로거나 넓은
// 기기)는 지금 방향 그대로 잠근다.
//
// 플랫폼별:
//   · Android Chrome — 전체화면 안에서만 허용된다. syncFullscreen 뒤에 건다.
//   · iPhone Safari  — screen.orientation.lock 이 없다. 아무 일도 안 난다.
//                      거긴 아래 alignImmersiveRotation 이 대신 받아 준다
//                      (앱의 CSS 회전을 즉시 되감아 화면을 세워 둔다).
/** 데스크톱 미리보기는 물리 방향이 없다 — 잠글 것도 풀 것도 없고, 목업 프레임을
 *  CSS 로 눕히는 쪽이라 브라우저 창 방향을 건드리면 오히려 방해가 된다. */
function noPhysicalOrientation() {
  return (
    typeof window === "undefined" ||
    (typeof window.matchMedia === "function" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches)
  );
}

function lockOrientation(kind: "portrait" | "landscape") {
  if (noPhysicalOrientation()) return;
  try {
    const so = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
      | undefined;
    so?.lock?.(kind)?.catch(() => {});
  } catch {}
}

/** 축소했는데 폰이 아직 누워 있는 동안은 전체화면을 유지한다 — 바가 눕힌 변에
 *  남는 걸 막는 유일한 방법이다(웹은 OS 방향을 못 돌린다). 폰을 세우면 그때
 *  전체화면을 나가서 세로 화면의 상태바·내비바를 되돌린다.
 *
 *  '세웠나'는 뷰포트로 본다 — 전체화면이어도 물리 회전은 그대로 오므로
 *  innerHeight >= innerWidth 가 되는 순간이 곧 세로다. */
function keepBarsHiddenUntilUpright() {
  if (typeof window === "undefined") return;
  const done = () => {
    window.removeEventListener("resize", check);
    window.removeEventListener("orientationchange", check);
    clearTimeout(timer);
  };
  const check = () => {
    if (window.innerHeight < window.innerWidth) return;
    done();
    syncFullscreen(false);
    // 세워졌으니 CSS 로 세워 두던 것도 정리한다(syncImmersiveWithLandscape 도
    // 같은 일을 하지만, 그쪽이 안 도는 경로가 있어 여기서도 못 박는다).
    document.documentElement.dataset.forcePortrait = "false";
    window.dispatchEvent(new Event("resize"));
  };
  window.addEventListener("resize", check);
  window.addEventListener("orientationchange", check);
  // 아무 일도 안 일어나면 30초 뒤엔 그냥 바를 되돌린다 — 전체화면이 영영 남는
  // 것보단 낫다.
  const timer = setTimeout(() => {
    done();
    syncFullscreen(false);
  }, 30000);
}

function unlockOrientation() {
  if (noPhysicalOrientation()) return;
  try {
    window.screen?.orientation?.unlock?.();
  } catch {}
}

export const IMMERSIVE_EVENT = "immersivechange";

export function readImmersive(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.immersive === "true";
}

// ── 확대할 때 방향까지 정한다 ────────────────────────────────────────────
// 기준: '영상이 가장 커지는 상태로 간다'(사용자 결정). 유튜브 전체화면과 같은
// 개념이다 — 회전 버튼이 따로 있는 게 아니라, 전체화면 하나가 방향까지 정한다.
//
// 판정은 간단하다: 프레임이 세로로 길면 눕힌다. 16:9 영상 기준으로 이게 곧
// '면적 최대'와 같은 답이 된다. 360×780 이면 세로로는 360×203 인데 눕히면
// 780×439 로 4.7배다 — 세로로 아무리 늘려도 영상은 폭에 묶여 검은 여백만 는다.
// 반대로 이미 넓은 기기(780×780·864×648·1080×792)는 눕히면 오히려 작아지므로
// 그 자리에서 몰입만 한다.
//
// 다채널도 같은 규칙을 쓴다. 그리드는 배치가 알아서 바뀌어 이득이 단일만큼
// 크진 않지만, 같은 버튼이 화면마다 다르게 동작하면 안 된다.
const ROTATED_FLAG = "immersiveRotated";

// 눕혔을 때 영상이 이 배수 이상 커질 때만 돌린다. 회전은 사용자가 폰을 직접
// 돌려야 하는 동작이라, 조금 커지는 정도로는 오히려 번거롭다(사용자 결정).
// 기기별 실제 배수 — 1.5 를 넘는 건 폰 계열뿐이다:
//   360×780 3.16 / 480×780 2.64 / 620×780 1.58 / 405×648 2.56  → 돌린다
//   750×832 1.23 / 780×780 1.00                                 → 그대로 (차이 작음)
//   864×648 0.56 / 1080×780 0.52 / 1080×792 0.54                → 그대로 (오히려 작아짐)
// 1.3 으로 낮춰도 이 목록에선 결과가 같다. 여유를 두고 1.5 로 잡았다.
//
const ROTATE_GAIN = 1.5;

// 회전했을 때 '확대로까지' 갈지는 더 깐깐하게 본다(사용자 결정 2026-08-11).
// 확대 버튼은 이미 '크게 보겠다'는 의사표시라 조금만 이득이어도 눕히는 게 맞지만,
// 회전은 그냥 방향만 바꾸려는 것일 수도 있다. 비슷비슷하면 눕히기만 하고 화면은
// 그대로 두는 게 덜 놀랍다("비율이 어느정도 비슷하면 그냥 회전시키면 어때?").
//
//   360×780 3.16 / 480×780 2.64 / 405×648 2.56  → 회전하면 확대까지
//   620×780 1.58                                 → 회전만 (영상은 커지지만 애매)
//   750×832 1.23 / 780×780 1.00 / 그 이상        → 회전만
const AUTO_IMMERSIVE_GAIN = 2.0;

/** 프레임 w×h 안에 16:9 영상이 들어갈 때의 면적. */
function fitArea(w: number, h: number): number {
  const r = 16 / 9;
  return w / h >= r ? h * r * h : w * (w / r);
}

/** 눕히는 게 확실히 이득인가. 지금 면적 대비 눕혔을 때 면적으로 판정한다.
 *  기준은 단일 영상(16:9)이다 — 다채널은 배치가 알아서 바뀌어 이득이 작지만,
 *  같은 버튼이 화면마다 다르게 동작하면 안 되므로 한 기준으로 통일한다. */
function shouldRotate(scope: DeviceScope = 0): boolean {
  const w = readDeviceWidth(undefined, scope);
  const h = readDeviceHeight(scope);
  const now = fitArea(w, h);
  if (!(now > 0)) return false;
  return fitArea(h, w) / now >= ROTATE_GAIN;
}

// ── 가로가 되면 자동으로 확대 ────────────────────────────────────────────
// 화면이 가로로 길어지면 확대 모드로 들어간다(사용자 결정 2026-08-11).
// 앱 안의 '왼쪽으로 회전'이든, 실기기를 손으로 눕힌 것이든 똑같이 본다 —
// 눕히는 행동 자체가 '영상 크게 보고 싶다'는 신호라, 어느 쪽으로 눕혔는지에
// 따라 다르게 동작하면 안 된다(유튜브·넷플릭스도 같은 규칙).
// 눕힌 화면에서 헤더·목록·탭바를 그대로 두면 영상이 오히려 작아진다 — 눕히는
// 목적 자체가 영상을 크게 보는 것이라, 가로 = 영상만 화면으로 맞춘다.
//
// 다만 아무 때나는 아니다. 눕혀서 영상이 확실히 커지는 기기에서만 그렇게 하고,
// 눕혀도 별로 안 커지는 기기(620×780 · 780×780 · 1080×792 등)는 회전을 그냥
// '방향 전환'으로 둔다. 같은 회전이 기기마다 다르게 동작하는 게 아니라,
// '영상이 커지느냐'는 하나의 기준으로 갈리는 것이다(AUTO_IMMERSIVE_GAIN).
const BY_ROTATE_FLAG = "immersiveByRotate";

/** 방향 전환으로 볼 면적 오차 허용치. 회전은 가로세로만 맞바뀌어 면적이 그대로고
 *  (476×752 → 752×476 = 1.00 배), 폴더블 펼침은 화면이 통째로 커진다(1.83 배).
 *  주소창이 뜨고 지는 정도(±10~15%)는 회전으로 봐야 하므로 0.25 로 둔다. */
const AREA_KEEP_TOLERANCE = 0.25;

/** 확대를 켜고 끌지 판단할 때 쓰는 '기기 자체의 방향'.
 *
 *  readDeviceWide 와 다르다. 그쪽은 '사용자 눈에 가로로 보이는가'라, 확대가
 *  앱을 CSS 로 눕혀 놓은 것도 가로로 친다. 확대 판정에 그걸 쓰면, 확대(앱을
 *  눕힘) 상태에서 폰까지 눕혔을 때 두 회전이 상쇄돼 '세로로 돌아왔다'로 읽히고
 *  확대가 꺼진다 — CSS 회전은 켜진 채로 남아 화면이 두 번 돈 꼴이 된다
 *  (사용자 지적: "확대 모드를 했다 세로에서? 근데 그러고 가로로 돌리잖아?
 *   그럼 두번 회전에서 이상하게 돼").
 *
 *  그래서 여기선 앱의 CSS 회전을 빼고 기기 자체만 본다. 데스크톱 미리보기는
 *  물리 기기가 없어 CSS 회전이 곧 기기 방향이므로 readDeviceWide 그대로다. */
function deviceOwnWide(): boolean {
  if (typeof window === "undefined") return false;
  const desktopPreview =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (desktopPreview) return readDeviceWide();
  return window.innerWidth > window.innerHeight;
}

/** 지금 가로 상태가 세로였을 때보다 영상이 확실히 큰가. shouldRotate 의 반대편 —
 *  이미 눕혀 놓은 상태에서 판정하므로 지금 크기가 가로, 맞바꾼 게 세로다. */
function landscapeIsMuchBetter(): boolean {
  const w = readDeviceWidth();
  const h = readDeviceHeight();
  const portrait = fitArea(h, w);
  if (!(portrait > 0)) return false;
  return fitArea(w, h) / portrait >= AUTO_IMMERSIVE_GAIN;
}

/** 방향이 바뀔 때마다 확대 상태를 맞춘다. 가로가 되면(그리고 그게 이득이면)
 *  확대를 켜고, 그때 켠 것이었다면 세로로 돌아올 때 끈다. 사용자가 확대
 *  버튼으로 직접 켠 건 건드리지 않는다(플래그로 구분).
 *
 *  '가로인가'는 readDeviceWide 로 본다 — 앱이 돌린 회전과 실기기 물리 회전을
 *  한 값으로 묶어 주는 유일한 출처다(useDeviceWidth.ts). */
// 직전에 본 화면 크기·방향. '가로다'가 아니라 '가로가 됐다'로 판정하기 위한 것 —
// 처음부터 가로인 상태(가로로 긴 프리셋을 고르거나, 가로로 든 채 앱을 열거나)
// 까지 확대로 끌고 가면 안 된다. 눕히는 '동작'만 신호로 본다.
//
// 방향(boolean)만 들고 있으면 '눕혔다'와 '다른 기기를 골랐다'를 못 가른다.
// 크기까지 기억해 두면 회전은 w·h 가 정확히 맞바뀐 것으로 알아볼 수 있다.
let lastState: { w: number; h: number; wide: boolean } | null = null;

/** 지금 크기·방향을 '기준값'으로만 기록한다(확대는 건드리지 않는다).
 *  데스크톱 미리보기에서 프리셋을 바꾸면 방향이 통째로 달라지는데, 그건
 *  '눕힌' 게 아니라 다른 기기를 고른 것이다. 기록만 해 두지 않으면 직전
 *  기기의 방향이 남아, 새 기기에서 눕혀도 '이미 가로였다'로 보고 지나친다.
 *
 *  단 회전일 때는 손대지 않는다 — 회전도 devicechange 를 같이 쏘는데, 여기서
 *  기준을 먼저 갱신해 버리면 뒤이어 오는 회전 신호가 '변화 없음'이 된다. */
export function noteDeviceOrientation() {
  if (typeof document === "undefined") return;
  const w = readDeviceWidth();
  const h = readDeviceHeight();
  if (lastState && w === lastState.h && h === lastState.w) return;
  lastState = { w, h, wide: deviceOwnWide() };
}

export function syncImmersiveWithLandscape() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  // 축소가 세워 둔 '강제 세로'는 폰을 실제로 세우면 할 일이 끝난다.
  if (window.innerHeight >= window.innerWidth) {
    if (root.dataset.forcePortrait === "true") {
      root.dataset.forcePortrait = "false";
      window.dispatchEvent(new Event("resize"));
    }
  }
  const w = readDeviceWidth();
  const h = readDeviceHeight();
  const wide = deviceOwnWide();
  const prev = lastState;
  lastState = { w, h, wide };
  if (prev === null || prev.wide === wide) return;
  // '눕힌 것'인가 '화면이 커진 것'인가. 폴더블은 펼치면 가로세로가 뒤집히면서
  // 화면 자체가 넓어지는데, 그건 회전이 아니라 다른 화면이 된 것이다 —
  // 접힘 화면 그대로 커지길 기대하는데 확대로 들어가 버렸다(사용자 지적
  // 2026-09-04, Z 폴드 8: "접어있다가 펼치니까 ... 확대 버튼 누른 것 처럼 바뀌네").
  //
  // 회전은 면적이 그대로다(476×752 → 752×476, 1.00배). 펼침은 1.83 배다.
  // 그래서 면적이 크게 달라지면 회전으로 안 본다.
  //
  // 눕힘 이득(landscapeIsMuchBetter)만으로는 못 거른다 — 펼침 933×704 는
  // 1.76 배라 통과 못 하지만, 주소창이 떠서 높이가 660 아래로만 내려가면
  // 2.0 을 넘어 켜진다. 실기기에서 걸린 게 그 경우다(높이 660 = 경계).
  const area = w * h;
  const prevArea = prev.w * prev.h;
  const rotated =
    prevArea > 0 && Math.abs(area / prevArea - 1) <= AREA_KEEP_TOLERANCE;
  if (wide) {
    if (readImmersive()) return;
    if (!rotated) return;
    // '눕혔다'가 아니라 '원래 방향으로 돌아왔다'면 확대할 일이 아니다.
    // 데스크톱 미리보기에는 가로로 긴 프리셋(1080×780 등)이 있는데, 그걸
    // 세로로 돌렸다가 되돌리면 '세로 → 가로' 전환으로 보여 확대가 켜졌다
    // (사용자 지적: "확대모드를 안했는데 되돌아올 때는 왜 확대모드가 되는거야").
    // data-landscape 는 '기본 방향에서 돌려 놓은 상태'라, 되돌아온 순간엔
    // false 다 — 그걸로 가른다.
    // 실기기는 이 플래그를 안 쓰고(물리 회전은 뷰포트만 바뀐다) 폰의 기본
    // 방향은 세로이므로, 미리보기에서만 따진다.
    const desktopPreview =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (desktopPreview && !readDeviceLandscape()) return;
    if (!landscapeIsMuchBetter()) return;
    root.dataset.immersive = "true";
    root.dataset[BY_ROTATE_FLAG] = "true";
    syncFullscreen(true);
    window.dispatchEvent(new Event(IMMERSIVE_EVENT));
    setBarColor(true); // 확대 화면은 검정 — 상태바도 검정으로.
    return;
  }
  // 세로가 됐다. 확대 화면은 '가로로 눕힌 영상'이라 세로에 남겨 두면 위아래로
  // 검은 띠만 남는다 — 눕혀서 켜진 확대는 여기서 같이 정리하고 보통 화면으로
  // 돌아온다.
  //
  // 단 '확대 버튼으로 켠 확대'는 예외다. 그건 방향과 무관하게 고정이고, 나가는
  // 길은 축소 버튼뿐이다(사용자 지정: "세로에서 확대모드 눌렀는데 가로로
  // 전환되는 상황의 경우는, 디바이스 눕혀도 고정이야 그냥. 그리고 그 상태에서
  // 축소모드 하면 세로로 돌아오는거고"). 실기기에선 애초에 방향을 잠가 두므로
  // (lockOrientation) 여기까지 잘 안 오지만, 잠금이 없는 아이폰 사파리가 있다.
  //
  // 데스크톱 미리보기는 예전 규칙 그대로 둔다 — 거긴 물리 방향이 없고 좌측
  // '왼쪽으로 회전'이 곧 방향이라, 안 끄면 '세로인데 확대 화면'이 남는다
  // (사용자 지적: "그 상태에서 또 가로 또는 세로로 눕히면 또 돌아가면 어떡해").
  if (!readImmersive()) return;
  if (
    !noPhysicalOrientation() &&
    root.dataset[BY_ROTATE_FLAG] !== "true"
  ) {
    return;
  }
  root.dataset[BY_ROTATE_FLAG] = "false";
  // 이미 세로다 — 확대를 끄면서 방향을 또 되돌릴 일은 없다.
  root.dataset[ROTATED_FLAG] = "false";
  root.dataset.immersive = "false";
  syncFullscreen(false);
  window.dispatchEvent(new Event(IMMERSIVE_EVENT));
  // 확대에서 잡힌 검은 상태바를 흰색으로 되찾는다(exitImmersive 와 같은 이유).
  requestAnimationFrame(() => setBarColor(false));
  // 회전 연출(350ms) 중 검은 화면이 다시 그려지며 색이 도로 잡히는 경우가 있어
  // 연출이 끝난 뒤 한 번 더 못 박는다.
  setTimeout(() => setBarColor(false), 450);
}

/** 지금 확대가 '앱을 눕혀서' 만든 상태인가. 좌측 패널의 회전 버튼이 이걸 보고
 *  '원복'(확대만 끄면 방향도 같이 돌아옴)인지 '직접 회전'인지 가른다. */
export function readImmersiveRotated(): boolean {
  if (typeof document === "undefined") return false;
  return (
    readImmersive() && document.documentElement.dataset[ROTATED_FLAG] === "true"
  );
}

/** 지금 확대가 '기기를 눕혀서' 켜진 상태인가(syncImmersiveWithLandscape).
 *  readImmersiveRotated 와 짝이다 — 둘 중 하나면 '세로 기기를 가로로 돌려서 된
 *  확대'다. 폴드8 펼침처럼 제자리 확대되는 기기는 둘 다 아니다. */
export function readImmersiveByRotate(): boolean {
  if (typeof document === "undefined") return false;
  return (
    readImmersive() && document.documentElement.dataset[BY_ROTATE_FLAG] === "true"
  );
}

/** 확대 중 폰을 눕혀도 앱은 아무것도 안 한다 — 그냥 냅둔다(사용자 지정:
 *  "가로 모드로 된 경우는 그냥 냅둬야지"). 나가는 길은 축소 버튼뿐이다.
 *
 *  전에는 여기서 CSS 회전을 되감았다(alignImmersiveRotation). 물리 회전 한 번에
 *  resize 가 여러 번 오는데 판정은 DOM 속성으로 해서 되감기가 겹쳐 나갔고,
 *  막아 놔도 React 리렌더 한 박자가 '한 번 더 도는' 것으로 보였다. 지금은 그
 *  맞바꿈을 CSS 미디어쿼리가 한다(globals.css 의 `@media (orientation: portrait)`)
 *  — 상태를 아무도 안 건드리니 눕혀도 조용하다.
 *
 *  거기에 더해 아예 OS 방향을 잠근다(lockOrientation) — 되는 곳(안드로이드
 *  크롬)에서는 뷰포트조차 안 돌아 정말로 고정이다. */

/** 딤의 확대/축소 버튼에서 호출. 지금 상태를 뒤집는다.
 *  전체화면·회전은 '사용자 조작' 안에서만 허용되므로 버튼 핸들러인 여기서 바로
 *  부른다 — 상태가 바뀐 뒤 effect 에서 부르면 제스처가 끊겨 거부된다. */
export function toggleImmersive(scope: DeviceScope = 0) {
  if (readImmersive()) {
    exitImmersive();
    return;
  }
  // 확대로 들어가면 '강제 세로'는 무효 — 남으면 확대 화면까지 세워 버린다.
  document.documentElement.dataset.forcePortrait = "false";
  // 확대에 들어가면 방향을 잠근다 — 눕혀도 그냥 고정이다(사용자 지정).
  // 전체화면 안에서만 허용되므로 전체화면이 잡힌 뒤에 건다. 잠글 방향은
  // '기기가 있어야 할 방향'이다: 앱을 CSS 로 눕혀 만든 가짜 가로라면 기기는
  // 세로로 있어야 하고, 안 눕혔으면 지금 방향 그대로다.
  // 눕힐지는 '누른 그 기기'로 판단한다. 비교하기에서는 자리마다 해상도가 다를 수
  // 있는데(compareSize), 늘 시안 기기만 보면 360 짜리 비교 기기에서 확대를 눌러도
  // 시안이 넓적하다는 이유로 안 눕었다(사용자 지적 2026-08-26: "비교하기에서는
  // 그냥 제자리 확대 되네"). 회전 자체는 화면 전체가 같이 도는 게 맞다 — 나란히
  // 세운 기기들이 따로 놀면 비교가 안 된다.
  const willRotate = !readDeviceLandscape() && shouldRotate(scope);
  const lockTo: "portrait" | "landscape" = willRotate
    ? "portrait"
    : window.innerWidth > window.innerHeight
      ? "landscape"
      : "portrait";
  syncFullscreen(true).then(() => lockOrientation(lockTo));
  // 세로로 긴 프레임이면 눕혀야 영상이 커진다(ROTATE_GAIN). 이미 가로면 그대로.
  //
  // 실기기에서도 눕힌다. 잠깐 '실기기에선 안 눕힌다'로 뒀었는데 — 앱만 CSS 로
  // 돌면 OS 상태바·내비바는 세로 그대로라 콘텐츠만 옆으로 누워서였다 — 그건
  // 전체화면을 빼 둔 동안의 이야기다. 지금은 확대가 전체화면으로 그 바들을
  // 같이 걷으므로 어긋날 상대가 없다(syncFullscreen). 360 처럼 세로로 긴
  // 기기에서 확대가 안 눕는 게 오히려 어색하다는 지적이 있었다.
  if (willRotate) {
    document.documentElement.dataset[ROTATED_FLAG] = "true";
    // 확대 화면은 '회전이 끝난 뒤'에 켠다. 먼저 켜면 도는 동안 세로 프레임에
    // 가로용 확대 화면이 그려져 '제자리 확대 한 번 → 다시 가로로' 두 단계로
    // 보인다(사용자 지적). 이러면 보통 화면이 그냥 한 번 돌고, 다 돌면 확대
    // 화면이 된다.
    //
    // 전체화면(syncFullscreen)만은 위에서 미리 부른다 — 사용자 조작 안에서만
    // 허용되는 API 라 회전이 끝난 뒤에 부르면 제스처가 끊겨 거부된다.
    const onRotated = () => {
      window.removeEventListener(LANDSCAPE_EVENT, onRotated);
      document.documentElement.dataset.immersive = "true";
      window.dispatchEvent(new Event(IMMERSIVE_EVENT));
      setBarColor(true); // 확대 화면은 검정 — 상태바도 검정으로.
      // 한 번 더 시도한다. 위에서 이미 눌렀지만, 안드로이드는 회전 연출 도중에
      // 잡은 전체화면이 풀리는 경우가 있다(사용자 지적 2026-08-18: "디바이스
      // 눕혔을때는 상태바 사라지는데, 확대버튼 눌렀을때도 사라지면 안돼?").
      // 이미 걸려 있으면 아무 일도 안 한다.
      if (!document.fullscreenElement) syncFullscreen(true);
    };
    window.addEventListener(LANDSCAPE_EVENT, onRotated);
    requestDeviceRotate(true);
    return;
  }
  document.documentElement.dataset.immersive = "true";
  window.dispatchEvent(new Event(IMMERSIVE_EVENT));
  setBarColor(true); // 확대 화면은 검정 — 상태바도 검정으로.
}

/** 몰입 모드를 끈다. 확대하면서 눕힌 거였다면 방향도 원래대로 되돌린다 —
 *  사용자가 직접 눕혀 둔 가로는 건드리지 않는다(플래그로 구분). */
export function exitImmersive() {
  if (!readImmersive()) return;
  const ds = document.documentElement.dataset;
  // 확대가 눕힌 것이었나 / 눕혀서 켜진 것이었나. 둘 다 '세로에서 시작해 가로가
  // 된' 경우라, 축소하면 세로로 돌아가야 한다(사용자 지적: "가로 회전했다가
  // 축소 버튼 누르면 세로로 돌아가야지. 왜 가로 모드 고정되어잇어?").
  // 예전엔 앞쪽(확대가 눕힌 경우)만 되돌려서, 회전으로 켜진 확대를 끄면 가로에
  // 남았다.
  ds.immersive = "false";
  // 지우기 전에 읽어 둔다 — 아래에서 '앱이 눕힌 것이었나'를 이걸로 가른다.
  const wasRotatedByApp = ds[ROTATED_FLAG] === "true";
  const wasOpenedByRotate = ds[BY_ROTATE_FLAG] === "true";
  ds[ROTATED_FLAG] = "false";
  ds[BY_ROTATE_FLAG] = "false";
  // 축소 뒤에 화면을 세로로 세울 기기인가. '지금 누워 있다'만으로는 부족하다 —
  // 갤럭시 Z 폴드처럼 펼치면 원래 가로인 기기가 있어서다. 거기서는 확대가
  // 눕히지도 않는데(shouldRotate false) 축소만 세워 버려, 누르지도 않은 회전이
  // 일어났다(사용자 지적 2026-09-03, Z 폴드 8 펼침: "확대 버튼을 눌러서
  // 확장되었다가, 다시 축소 버튼을 누르면 화면이 돌아가").
  //
  // 그래서 '눕는 게 확실히 이득인 기기'일 때만 세운다 — 폰처럼 가로가 영상을
  // 위해 일부러 취한 자세인 경우다. 기준은 가로 자동 확대와 같다
  // (AUTO_IMMERSIVE_GAIN): 폰(780×360)은 3.2 배로 통과, 폴드 펼침(864×648)·
  // 태블릿은 1.8 배로 안 통과.
  //
  // 아래 두 곳이 같은 값을 본다 — 전체화면을 언제 나갈지와, 화면을 세울지.
  // 둘이 어긋나면 '세우지도 않았는데 바만 계속 숨은' 상태가 된다.
  const touchDevice = !(
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches
  );
  const nowW = window.innerWidth;
  const nowH = window.innerHeight;
  const portraitFit = fitArea(nowH, nowW);
  const standUp =
    touchDevice &&
    nowW > nowH &&
    portraitFit > 0 &&
    fitArea(nowW, nowH) / portraitFit >= AUTO_IMMERSIVE_GAIN;
  // 확대에서 걸어 둔 잠금은 여기서 푼다. 다만 아래에서 '세로로 세우기' 잠금을
  // 새로 걸 수 있는데(폰이 아직 누워 있는 경우), 그건 이 뒤에 걸리므로 안 죽는다.
  unlockOrientation();
  {
    // 폰이 아직 누워 있으면 전체화면을 지금 나가지 않는다 — 나가면 바가 눕힌 변에
    // 뜬다. 아래 keepBarsHiddenUntilUpright 가 세워지는 순간 대신 나간다.
    // 세울 일이 없는 기기(폴드 펼침·태블릿)는 지금 바로 나간다 — 안 그러면
    // 기다릴 '세워지는 순간'이 없어 바가 영영 숨은 채로 남는다.
    if (!standUp) syncFullscreen(false);
  }
  // 축소하면 앱이 걸어 둔 회전은 무조건 푼다. 어떤 경로로 눕었든(확대가 눕혔든,
  // 회전으로 켜졌든, 중간에 폰을 눕혔다 세웠든) 축소 뒤에는 기기 방향 그대로
  // 돌아와야 한다 — 플래그로 경로를 따지다 보니 어떤 순서에서는 눕은 채로
  // 남았다(사용자 지적: "눕힌 상황에서 축소하면 원래 세로 모드로 돌아와야지").
  // 조건을 걸지 않는다. 예전엔 data-landscape 가 true 일 때만 되돌렸는데, 폰을
  // 눕혀서 켜진 확대는 그 플래그를 안 세우므로(syncImmersiveWithLandscape) 그
  // 경로에선 축소해도 가로에 남았다(사용자 지적: "가로로 돌려졌을 때 축소버튼
  // 누르면 세로로 돌아와야지. 왜 그 가로 상태에서 축소되냐?").
  // 목표값 false 를 실어 보내므로 이미 세로면 상태가 안 바뀌어 아무 일도 안 난다.
  //
  // 다만 '앱이 눕힌 것'일 때만이다. 사용자가 먼저 회전 버튼으로 눕혀 둔 가로는
  // 축소한다고 되돌리면 안 된다 — 누르지도 않은 회전이 일어난다(사용자 지적
  // 2026-09-10, Z 폴드 8 펼침: "왼쪽으로 회전 후에 확대 버튼을 눌렀다가, 다시
  // 축소를 눌렀더니 원래대로 회전을 하네?"). 폴드 펼침은 이미 가로가 이득이
  // 아니라 확대가 눕히지 않으므로(shouldRotate false) ROTATED_FLAG 도 안 선다.
  // 그 상태에서 무조건 되돌리면 사용자가 잡아 둔 방향만 풀린다.
  //
  // 되돌리는 경우는 둘이다 — 확대가 눕혔거나(ROTATED_FLAG), 눕혀서 확대가
  // 켜졌거나(BY_ROTATE_FLAG). 실기기에서 폰을 눕혀 켜진 확대는 뒤쪽이라
  // "눕힌 상황에서 축소하면 세로로 돌아와야지"는 그대로 지켜진다.
  if (wasRotatedByApp || wasOpenedByRotate) requestDeviceRotate(false);
  // '바로' 세로로 — 축소는 회전 연출(0.35s) 없이 즉시 끝낸다(사용자 지정:
  // "축소 버튼 누르면 바로 세로 화면으로 이동하게 해").
  document.documentElement.dataset.rotateAnim = "false";
  // 폰이 아직 누워 있으면(아이폰 — 잠금이 없어 확대·가로 중에 눕는다) 화면을
  // 세로로 세워 둔다. 돌릴 방향은 기기 각도의 반대. 폰을 세우면
  // syncImmersiveWithLandscape 가 플래그를 끈다.
  {
    if (standUp) {
      const root = document.documentElement;
      // CSS 로 세워 두는 건 '앱만' 도는 것이라 OS 바는 눕힌 그대로 남는다
      // (사용자 지적 2026-08-18: "축소버튼 누르면 화면은 세로로 돌아가는데,
      // 디바이스 상태는 가로로 인지하고 있는거 같거든? 세로로 인지하게끔 상태바가
      // 이동되면 좋겠는데"). 그래서 먼저 OS 방향 잠금을 시도한다 — 되면 창째로
      // 돌아가서 상태바·내비바도 같이 세로로 온다. 설치본에서만 허용된다.
      const cssPortrait = () => {
        const raw =
          (window as unknown as { orientation?: number }).orientation ??
          window.screen?.orientation?.angle ??
          90;
        const a = typeof raw === "number" && raw !== 0 ? raw : 90;
        root.style.setProperty("--force-rot", `${-((a + 360) % 360)}deg`);
        root.dataset.forcePortrait = "true";
        // 치수가 맞바뀌었음을 배치들이 다시 읽게 한다.
        window.dispatchEvent(new Event("resize"));
      };
      // OS 방향을 세로로 돌리는 건 웹에서 못 한다. screen.orientation.lock 은
      // 안드로이드 크롬에서 전체화면 안에서만 허용되는데, 축소는 전체화면을
      // 나가는 동작이라 그 순간 잠금이 죽는다(실기기 확인 2026-08-18: 잠금 시도가
      // 아무 일도 안 했다). 그래서 방향 대신 '바' 쪽을 정리한다 —
      // 폰이 아직 누워 있는 동안에는 전체화면을 유지해 바를 아예 안 보이게 두고,
      // 폰을 세우면 그때 전체화면을 나가 바를 되돌린다. 눕힌 변에 바만 덩그러니
      // 남는 그림(사용자 지적)이 사라진다.
      cssPortrait();
      // 확대 중에 전체화면이 안 잡혀 있었다면(요청이 거부됐던 경우) 지금 잡는다.
      // 축소는 버튼을 누른 순간이라 사용자 조작 창이 열려 있어 허용된다 — 이걸
      // 안 하면 '유지할 전체화면'이 없어 바가 눕힌 변에 그대로 남는다.
      if (!document.fullscreenElement) syncFullscreen(true);
      keepBarsHiddenUntilUpright();
    }
  }
  window.dispatchEvent(new Event(IMMERSIVE_EVENT));
  // 상태바 색을 흰색으로 되찾는다. 확대는 검은 화면이 안전 영역까지 덮는
  // 배치라(globals.css 의 padding:0) 사파리가 상태바 색을 검정으로 잡아 두는데,
  // 확대는 폰을 실제로 돌리는 게 아니라 사파리가 다시 잴 계기가 없다 — 그래서
  // setBarColor 가 안전영역 계산을 강제로 다시 시킨다(refreshSafeAreaTint).
  // 회전을 안 하는 경로(이미 세로)도 있으므로 회전 쪽에 맡기지 않고 여기서
  // 직접 부른다. 흰 프레임으로 다시 그려진 다음이라야 해서 한 프레임 뒤에.
  requestAnimationFrame(() => setBarColor(false));
  // 회전 연출(350ms) 중 검은 화면이 다시 그려지며 색이 도로 잡히는 경우가 있어
  // 연출이 끝난 뒤 한 번 더 못 박는다.
  setTimeout(() => setBarColor(false), 450);
}

/** 몰입 여부를 구독한다. SSR·첫 렌더는 꺼짐(false)으로 맞춰 하이드레이션 불일치를 막는다. */
export function useImmersive(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => {
      const on = readImmersive();
      setOn(on);
      // 확대인데 전체화면이 안 걸려 있으면(회전 경로에서 놓친 경우) 다시 시도한다.
      // 사용자 조작 창이 닫혔으면 조용히 거부된다 — 그때는 바가 남을 뿐이다.
      if (on && !document.fullscreenElement) syncFullscreen(true);
    };
    sync();
    window.addEventListener(IMMERSIVE_EVENT, sync);
    // 안드로이드에선 뒤로가기·스와이프로 전체화면만 빠져나올 수 있다. 그때
    // 확대 상태만 남으면 화면과 어긋나므로 같이 되돌린다.
    const onFs = () => {
      if (!document.fullscreenElement && readImmersive()) exitImmersive();
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener(IMMERSIVE_EVENT, sync);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, []);
  return on;
}

/** 지금 확대가 '앱을 눕혀서' 만든 상태인가를 구독한다.
 *
 *  딤 여백이 이걸 본다(사용자 지정 2026-08-18: "세로, 가로 모드에서 확대 버튼
 *  눌러서 제자리 확대되면, 딤 아이콘 좌우 마진 그대로 유지"). 화면이 가로냐가
 *  아니라 '확대가 화면을 돌렸느냐'가 기준이다 — 폰을 이미 눕힌 상태에서 확대를
 *  누르면 아무것도 안 돌아가므로 여백도 그대로여야 한다.
 *  SSR·첫 렌더는 false. */
export function useImmersiveRotated(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(readImmersiveRotated());
    sync();
    const evts = [IMMERSIVE_EVENT, LANDSCAPE_EVENT, "resize"];
    evts.forEach((e) => window.addEventListener(e, sync));
    return () => evts.forEach((e) => window.removeEventListener(e, sync));
  }, []);
  return on;
}

/** readImmersiveByRotate 의 훅판 — useImmersiveRotated 와 같은 이벤트로 다시 읽는다. */
export function useImmersiveByRotate(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(readImmersiveByRotate());
    sync();
    const evts = [IMMERSIVE_EVENT, LANDSCAPE_EVENT, "resize"];
    evts.forEach((e) => window.addEventListener(e, sync));
    return () => evts.forEach((e) => window.removeEventListener(e, sync));
  }, []);
  return on;
}

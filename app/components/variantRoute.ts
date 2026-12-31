"use client";

import { useEffect, useState } from "react";

// ============================================================================
// 지금 보고 있는 화면안(A-1 / A-2 / A-3 / A-4) — URL 을 안 건드리는 전환
// ============================================================================
// 안 전환을 router.push 로 하면 라우트가 바뀐다. iOS 사파리는 URL 이 바뀔 때마다
// (전체 새로고침이든 pushState 든) 접혀 있던 주소창/툴바를 다시 펼치는데, 이 앱은
// 스크롤이 없어서(globals.css 의 overflow:hidden + 100svh) 한 번 펼쳐지면 다시
// 접히지 않는다. 그래서 안을 한 번 바꾸면 그 뒤로 계속 툴바가 남아 있었다.
// 홈 탭에서 같은 문제를 없앤 방식(a1/a2/a3/a4 페이지가 홈 화면을 그 자리에 렌더)을
// 안 전환에도 그대로 적용한다 — 안들을 한 화면(AppShell)에서 상태로 갈아끼운다.
//
// 전달 방식은 eventThumbs / deviceRotate 와 같다: 문서 루트의 data 속성에 쓰고
// 이벤트를 쏘면 구독자들이 받는다. 안(AppShell)과 좌측 데스크톱 패널이 서로를
// import 하지 않고도 같은 값을 본다.
//
// 트레이드오프(사용자 결정): 주소창은 처음 들어온 안으로 남는다. 안을 바꾼 뒤
// 링크를 복사해 공유하면 보고 있던 안이 아니라 진입한 안이 열린다. 새로고침도
// 마찬가지로 URL 의 안으로 돌아온다.
// ============================================================================

export type VariantKey = "a1" | "a2" | "a3" | "a4" | "a4m01";

export const VARIANT_EVENT = "variantchange";

const KEYS: VariantKey[] = ["a1", "a2", "a3", "a4", "a4m01"];

/** 안 이름. 시안 목록 시트·좌측 패널·각 안의 상단 제목이 전부 여기서 읽는다 —
 *  UT 중 지금 어느 안을 보고 있는지 화면 위에서 바로 읽히게 하려고 원래
 *  장소명("8층 사무실 A") 자리에 이 이름을 쓴다(사용자 요청 2026-08-11). */
export const VARIANT_LABEL: Record<VariantKey, string> = {
  a1: "A-1안",
  a2: "A-2안",
  a3: "A-3안",
  a4: "A-4안",
  a4m01: "A-4(수정01)",
};

/** 고르는 자리(기기 위 칩 · 좌측 패널 · 시안 목록 시트 · 비교 대상)에 내놓을 안.
 *  지금은 A-4안만 남기고 나머지는 숨긴다(사용자 지정 2026-12-30). 지운 게 아니라
 *  목록에서만 뺀 것이라 /a1 · /a4m01 같은 주소로는 그대로 열린다 — 되살리려면
 *  여기에 키만 다시 넣으면 네 자리가 같이 돌아온다. */
export const VISIBLE_VARIANTS: VariantKey[] = ["a4"];

/** 'As Is 단독 보기'를 칩·좌측 패널에 내놓을지. */
export const SHOW_ASIS_VARIANT: boolean = false;

/** 비교하기의 왼쪽 대상으로 As Is 를 내놓을지. 예전엔 기본 상대였는데 뺐다(사용자
 *  지정 2026-12-31: "비교하기 할 때 As Is 나오는 것도 지워"). 끄면 비교 자리는
 *  내놓은 안(VISIBLE_VARIANTS)만 서고, 기본 상대도 그 첫째다 — 같은 안을 해상도만
 *  달리해 나란히 보는 용도다. AsIsPanel 의 현행 앱 재현은 그대로 남아 있다. */
export const SHOW_ASIS_COMPARE: boolean = false;

/** 경로(/a1·/a2·/a3·/a4·/a4m01)에서 안 키를 뽑는다. 모르면 A-4안(기본 진입).
 *  기본 안은 A-1 → A-4 로 바뀌었다(사용자 지정 2026-09-07). 이 함수와 루트(/)
 *  리다이렉트·옛 경로 /a 가 같은 '기본 안' 하나를 따라간다 — 셋이 어긋나면
 *  들어온 문으로 보는 안이 달라진다.
 *  옛 경로 /a 는 한때 A안(지금의 A-2안)이었지만, 지금은 기본 안으로 보낸다 —
 *  그 링크를 저장해 둔 사람이 A-2안으로 떨어지던 걸 막는다.
 *  A-2안의 주소는 /a2 다. */
export function variantFromPath(pathname: string): VariantKey {
  const seg = pathname.replace(/^\/+|\/+$/g, "");
  return (KEYS as string[]).includes(seg) ? (seg as VariantKey) : "a4";
}

/** 문서 루트에서 현재 안을 읽는다. 아직 안 심겼으면 fallback. */
export function readVariant(fallback: VariantKey = "a4"): VariantKey {
  if (typeof document === "undefined") return fallback;
  const v = document.documentElement.dataset.variant;
  return (KEYS as string[]).includes(v ?? "") ? (v as VariantKey) : fallback;
}

/** 안을 바꾼다. 시안 목록 시트·좌측 패널이 이걸 부른다(URL 은 안 건드린다). */
export function requestVariant(v: VariantKey) {
  document.documentElement.dataset.variant = v;
  window.dispatchEvent(new Event(VARIANT_EVENT));
}

/**
 * 현재 안을 구독한다. initial 은 그 페이지의 라우트가 뜻하는 안이다 —
 * SSR·첫 렌더는 항상 initial 로 맞춰 하이드레이션 불일치를 막고, 마운트 직후
 * 문서 루트에 심어 좌측 패널과 값을 맞춘다.
 */
export function useVariant(initial: VariantKey): VariantKey {
  const [variant, setVariant] = useState<VariantKey>(initial);
  useEffect(() => {
    // 라우트로 새로 들어온 것이므로 그 안을 현재 값으로 심는다(직접 접속·뒤로가기).
    document.documentElement.dataset.variant = initial;
    setVariant(initial);
    const sync = () => setVariant(readVariant(initial));
    window.addEventListener(VARIANT_EVENT, sync);
    return () => window.removeEventListener(VARIANT_EVENT, sync);
  }, [initial]);
  return variant;
}

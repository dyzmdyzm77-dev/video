"use client";

import { useEffect } from "react";
import { keepFullscreen } from "./immersive";

// ============================================================================
// 실제 iPhone Duo 홈 화면 앱은 늘 전체화면으로 둔다
// ============================================================================
// Duo 는 iOS 가 화면 오른쪽 84 를 떼어 시계·와이파이를 그리고, 웹은 그 옆 867 만 받는다
// (실기기 계기판 2026-12-30: inner=867×669, 안전 영역 0). 웹은 그 띠에 못 그리고 못
// 가린다. 그런데 영상을 확대하면(전체화면 API) 그 띠가 사라진다(사용자 확인: "확대하면
// 사라져"). 사용자는 탭이 그 자리에 서고 시계·와이파이는 안 보이길 원한다 — 그래서
// 평소 화면도 전체화면으로 둔다.
//
// 전체화면은 사용자 조작 안에서만 걸 수 있어, 첫 터치 때 건다. 풀리면(쓸어내려 나가기
// 등) 다음 터치 때 다시 건다. 거부가 이어지면 그만둔다 — 터치마다 헛돌지 않게.
// 탭 자리는 sideRail 이 잡는다: 전체화면이 되면 창 폭이 화면 전체로 들어오고, 그때
// 레일을 오른쪽 끝 84 에 세운다.
// ============================================================================
export default function DuoFullscreen() {
  useEffect(() => {
    if (!keepFullscreen()) return;
    let pending = false;
    let fails = 0;
    const enter = () => {
      if (pending || fails >= 3 || document.fullscreenElement) return;
      pending = true;
      document.documentElement
        .requestFullscreen({ navigationUI: "hide" })
        .then(() => {
          fails = 0;
        })
        .catch(() => {
          fails += 1;
        })
        .finally(() => {
          pending = false;
        });
    };
    // 크기가 바뀌었으니 배치를 다시 읽게 한다.
    const onChange = () => window.dispatchEvent(new Event("resize"));
    const evts = ["touchend", "click"] as const;
    evts.forEach((e) => window.addEventListener(e, enter, { capture: true, passive: true }));
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      evts.forEach((e) => window.removeEventListener(e, enter, { capture: true }));
      document.removeEventListener("fullscreenchange", onChange);
    };
  }, []);
  return null;
}

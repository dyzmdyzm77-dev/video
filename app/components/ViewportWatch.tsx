"use client";

import { useEffect } from "react";
import { setBarColor } from "./deviceRotate";
import { hideDuoStrip, isRealDuo } from "./realDuo";

// ============================================================================
// 실기기에서 화면 크기가 바뀐 걸 놓치지 않게 지켜본다
// ============================================================================
// 배치를 정하는 훅들(useDeviceWidth · useGridLayout · useSideRail …)은 전부 resize
// 이벤트가 올 때 창 크기를 다시 읽는다. 그런데 iPhone Duo 홈 화면 앱은 접었다 펼 때
// 창 크기가 382×678 → 867×669 로 바뀌어도 그 값을 훅이 못 받았다 — 이벤트가 안 오거나
// 값이 바뀌기 전에 온다. 그러면 펼친 화면에 접힘 배치(2열 그리드 · 하단 탭)가 그대로
// 남는다(사용자 실기기 캡처 2026-12-30: 계기판은 867×669 · 레일 켜짐인데 화면은 세로
// 배치였다. 탭도 하단에 떴다 오른쪽에 떴다 했다).
//
// 그래서 터치 기기에선 창 크기·방향·안전 영역을 짧게 계속 재고, 마지막으로 알린 값과
// 달라지면 resize 를 한 번 쏜다. 훅은 안 고친다 — 다들 resize 를 듣고 있다.
// 데스크톱 미리보기는 목업이 자기 이벤트(devicechange 등)로 알리므로 안 돈다.
// ============================================================================
export default function ViewportWatch() {
  useEffect(() => {
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;" +
      "padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) " +
      "env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);";
    document.body.appendChild(probe);
    const landscape = window.matchMedia("(orientation: landscape)");
    const key = () =>
      [
        window.innerWidth,
        window.innerHeight,
        landscape.matches,
        getComputedStyle(probe).padding,
      ].join("|");
    let last = key();
    // 실제 Duo 는 오른쪽 띠를 검게 칠해 가린다. 접고 펴면 가릴지가 바뀌므로(펼침 세로는
    // 안 가린다) 크기가 바뀔 때마다 다시 맞춘다. 검은 화면(확대·가로)이면 원래 검정이다.
    // 뜬 직후엔 Next 가 theme-color 메타를 다시 써서 흰색으로 돌아가기도 한다 — 그래서
    // 한 번 맞추고 끝내지 않고, 아래 주기 점검에서 어긋나 있으면 다시 맞춘다.
    const tint = () => {
      if (!isRealDuo()) return;
      const d = document.documentElement.dataset;
      const dark = d.immersive === "true" || d.landscape === "true";
      const want = dark || hideDuoStrip() ? "#000000" : "#ffffff";
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      const bg = document.documentElement.style.backgroundColor;
      const bgWant = want === "#000000" ? "rgb(0, 0, 0)" : "rgb(255, 255, 255)";
      if (meta?.content === want && bg === bgWant) return;
      setBarColor(dark);
    };
    tint();
    // 진짜 resize 가 왔으면 훅들이 방금 읽은 값이 기준이다.
    const onResize = (e: Event) => {
      if (e.isTrusted) last = key();
      tint();
    };
    const check = () => {
      if (document.hidden) return;
      tint();
      const now = key();
      if (now === last) return;
      last = now;
      window.dispatchEvent(new Event("resize"));
    };
    window.addEventListener("resize", onResize);
    const evts = ["orientationchange", "pageshow", "focus"];
    evts.forEach((e) => window.addEventListener(e, check));
    document.addEventListener("visibilitychange", check);
    const id = window.setInterval(check, 250);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("resize", onResize);
      evts.forEach((e) => window.removeEventListener(e, check));
      document.removeEventListener("visibilitychange", check);
      probe.remove();
    };
  }, []);
  return null;
}

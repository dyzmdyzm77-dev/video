"use client";

import { useEffect, useRef } from "react";
import {
  panBy,
  wheelFactor,
  zoomBy,
  zoomFit,
  zoomReset,
  zoomStep,
} from "./viewZoom";

/** 글자를 치는 중인가 — 그때는 스페이스 · + · - 를 가로채지 않는다. */
const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);

/** 휠이 '빈 곳'에서 굴렀는가 — 기기 화면 · 왼쪽 패널 · 칩 줄 위가 아니다. 화면 위의
 *  휠은 앱 안의 스크롤이라 건드리지 않는다. */
const onEmpty = (el: EventTarget | null) =>
  !(el instanceof Element) ||
  !el.closest(
    ".app-safe-frame, .asis-frame, .desktop-variant-nav, .device-preset-chips",
  );

/**
 * 캔버스 확대 · 이동의 입력(데스크톱 미리보기 전용). 규칙은 viewZoom.ts 머리말.
 * 스페이스를 누르고 있는 동안은 화면 전체를 덮개로 덮어 끌기를 받는다 — 안 덮으면
 * 기기 화면 위에서 끌 때 앱 안의 버튼 · 스크롤이 먼저 받는다.
 */
export default function ViewPanZoom() {
  const cover = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const el = cover.current;
    if (!el) return;
    const space = (on: boolean) => {
      el.dataset.on = on ? "true" : "false";
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        // 브라우저의 페이지 확대 대신 목업만 키운다.
        if (e.target instanceof Element && e.target.closest(".desktop-variant-nav")) return;
        e.preventDefault();
        zoomBy(e.clientX, e.clientY, wheelFactor(e.deltaY, e.deltaMode !== 0));
        return;
      }
      if (!onEmpty(e.target)) return;
      e.preventDefault();
      panBy(-e.deltaX, -e.deltaY);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      if (e.code === "Space") {
        // 버튼에 초점이 있어도 눌리지 않게 — 스페이스는 여기서 '손' 이다.
        e.preventDefault();
        space(true);
        return;
      }
      if (e.altKey) return;
      if (e.shiftKey && !e.metaKey && !e.ctrlKey && e.code === "Digit1") {
        e.preventDefault();
        zoomFit();
      } else if (e.shiftKey && !e.metaKey && !e.ctrlKey && e.code === "Digit0") {
        e.preventDefault();
        zoomReset();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomStep(1);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        zoomStep(-1);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      // 놓을 때 초점 있는 버튼이 눌리는 것도 막는다(버튼은 keyup 에 눌린다).
      if (el.dataset.on === "true") e.preventDefault();
      space(false);
    };
    const off = () => space(false);

    let drag: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
      el.dataset.drag = "true";
      e.preventDefault();
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      panBy(e.clientX - drag.x, e.clientY - drag.y);
      drag = { x: e.clientX, y: e.clientY };
    };
    const up = () => {
      drag = null;
      el.dataset.drag = "false";
    };

    window.addEventListener("wheel", onWheel, { passive: false, capture: true });
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", off);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", off);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, []);

  return <div ref={cover} className="view-pan-cover" aria-hidden />;
}

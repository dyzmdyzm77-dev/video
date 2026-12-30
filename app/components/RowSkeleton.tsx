"use client";

import { useLayoutEffect, useRef, useState } from "react";

// ============================================================================
// 날짜·시각 줄 로딩 스켈레톤 — 그 줄에 실제로 있는 요소 모양 그대로 덮는다
// ============================================================================
// 예전엔 왼쪽에 막대 두 개(44 · 180)로 못 박혀 있어서, 시각 알약이 가운데이고 양
// 끝에 원 버튼이 있는 A-4 와 전혀 안 맞았다(사용자 지적 2026-12-31: "그 시간
// 알약부분도 스켈레톤 제대로"). 줄 구성이 안·모드마다 달라서 모양을 따로 적지 않고,
// 같은 줄의 형제 요소 자리를 재서 그린다 — 줄이 바뀌면 스켈레톤도 따라간다.
// 부모가 position:relative 인 줄이어야 한다.
// ============================================================================

type Box = { x: number; y: number; w: number; h: number };

export default function RowSkeleton({ visible }: { visible: boolean }) {
  return visible ? <Mirror /> : null;
}

function Mirror() {
  const ref = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  // 의존성 없음 — 떠 있는 동안 모드가 바뀌면 줄 구성도 바뀐다. 값이 같으면 안 고친다.
  useLayoutEffect(() => {
    const el = ref.current;
    const row = el?.parentElement;
    if (!el || !row || !row.offsetWidth) return;
    const base = row.getBoundingClientRect();
    // 데스크톱 목업은 프레임을 transform 으로 줄여 둔다 — 줄이기 전 값으로 되돌린다.
    const k = base.width / row.offsetWidth || 1;
    const next = Array.from(row.children)
      .filter((c) => c !== el)
      .map((c) => {
        const r = c.getBoundingClientRect();
        return {
          x: Math.round((r.left - base.left) / k),
          y: Math.round((r.top - base.top) / k),
          w: Math.round(r.width / k),
          h: Math.round(r.height / k),
        };
      })
      .filter((b) => b.w > 0 && b.h > 0);
    setBoxes((prev) =>
      JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
    );
  });
  return (
    <div
      ref={ref}
      className="pointer-events-none absolute inset-0 z-20 bg-white"
      aria-hidden
      data-row-skeleton=""
    >
      {boxes.map((b, i) => (
        <div
          key={i}
          className="skeleton-shimmer absolute rounded-full"
          style={{
            left: `${b.x}px`,
            top: `${b.y}px`,
            width: `${b.w}px`,
            height: `${b.h}px`,
          }}
        />
      ))}
    </div>
  );
}

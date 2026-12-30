"use client";

// ============================================================================
// 카메라 목록 로딩 스켈레톤 — 실제 목록과 같은 자리·같은 배치로 그린다
// ============================================================================
// 예전엔 배치를 안 보고 늘 2열이라, 오른쪽 패널(1열)에서도 2열로 떴다가 바뀌었다
// (사용자 지적 2026-12-31: "1줄짜리로 맞춰서 띄워줘"). 제목 막대도 뺐다 — 제목·탭은
// 이 영역 밖에 그대로 보이고 있어서, 막대만큼 타일이 아래로 밀려 있었다.
//   panel — 오른쪽 세로 패널: 1열, 좌우 16
//   grid  — 세로 2열, 좌우 20
//   row   — 가로 한 줄, 좌우 20 (타일 높이 = 영역 높이)
// ============================================================================

export type CameraListLayout = "panel" | "grid" | "row";

const WRAP: Record<CameraListLayout, string> = {
  panel: "flex flex-col gap-2 px-4 pt-3",
  grid: "grid grid-cols-2 content-start gap-2 px-5 pt-3",
  row: "flex gap-2 px-5 py-3",
};

const TILE: Record<CameraListLayout, string> = {
  panel: "aspect-video w-full flex-none",
  grid: "aspect-video",
  row: "aspect-video h-full flex-none",
};

export default function CameraListSkeleton({
  visible,
  layout,
}: {
  visible: boolean;
  layout: CameraListLayout;
}) {
  if (!visible) return null;
  return (
    <div
      className={`pointer-events-none absolute inset-0 z-20 overflow-hidden bg-white ${WRAP[layout]}`}
      aria-hidden
      data-list-skeleton={layout}
    >
      {Array.from({ length: 16 }).map((_, i) => (
        <div
          key={i}
          className={`skeleton-shimmer ${TILE[layout]}`}
          style={{ borderRadius: "4px" }}
        />
      ))}
    </div>
  );
}

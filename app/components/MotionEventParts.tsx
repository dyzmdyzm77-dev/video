"use client";

import { BASE } from "../basePath";
import { COLOR, PRIMITIVE, RADIUS, SPACE, TYPE } from "./designTokens";
import OptionSheet from "./OptionSheet";
import { EVENT_KINDS, type EventKind } from "./timelineEvents";

// ============================================================================
// '움직임 감지' 리스트(A-4 · A-4 수정01)의 조각 — 유형 칩 · 세로 줄 · 유형 필터
// ============================================================================
// Figma MoDU 36784:106542(사용자 지정 2026-12-31: "움직임 감지 이런식이야").
// 맨 위에 '이벤트 전체 ⌄' 필터, 그 아래 파란 유형 칩 + 날짜·시각 줄이 구분선으로
// 이어지고, 지금 재생 중인 줄 오른쪽에 체크가 선다.
// ============================================================================

export type MotionKind = EventKind | "all";

/** 세로 줄 높이 — 여백 16 + 칩 20 + 4 + 글자 18 + 여백 16 + 구분선 1.
 *  썸네일이 있든(클라우드) 없든(NVR) 같다. */
const ROW_H = 75;

/** 이상 상황(넘어짐·폭행) 칩 — 훑을 때 먼저 걸리도록 움직임(파랑)과 가른다. */
const ALERT_BG = "#E2202D";

const pad = (n: number) => String(n).padStart(2, "0");

/** 유형 칩 — 세로 줄과 가로 카드가 같은 걸 쓴다. */
export function MotionKindChip({ kind }: { kind: EventKind }) {
  return (
    <span
      className="inline-flex flex-none items-center self-start whitespace-nowrap leading-none"
      style={{
        height: "20px",
        padding: `0 ${SPACE.s8}px`,
        borderRadius: `${RADIUS.full}px`,
        fontSize: `${TYPE.size.sm}px`,
        fontWeight: TYPE.weight.bold,
        letterSpacing: "0.02em",
        color: COLOR.textOnAccent,
        backgroundColor: kind === "움직임" ? PRIMITIVE.blue400 : ALERT_BG,
      }}
    >
      {kind}
    </span>
  );
}

/** 세로 줄 하나. */
export function MotionEventRow({
  ms,
  kind,
  active,
  inset,
  thumb,
  onPick,
}: {
  ms: number;
  kind: EventKind;
  /** 지금 재생 중인 이벤트인가. */
  active: boolean;
  /** 좌우 여백(px) — 같은 자리 카메라 목록 타일과 같은 값. */
  inset: number;
  /** 썸네일(클라우드). NVR 은 없다. */
  thumb?: React.ReactNode;
  onPick: () => void;
}) {
  const d = new Date(ms);
  const date = `${pad(d.getFullYear() % 100)}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return (
    <button
      data-ms={ms}
      type="button"
      aria-current={active || undefined}
      onClick={onPick}
      className="flex w-full flex-none items-center text-left"
      style={{
        height: `${ROW_H}px`,
        gap: `${SPACE.s12}px`,
        // 여백은 줄이 갖는다 — 구분선은 테두리라 영역 끝에서 끝까지 간다.
        padding: `0 ${inset}px`,
        borderBottom: `1px solid ${COLOR.lineSubtle}`,
      }}
    >
      {thumb}
      <span
        className="flex min-w-0 flex-1 flex-col"
        style={{ gap: `${SPACE.s4}px` }}
      >
        <MotionKindChip kind={kind} />
        {/* 한 줄에 안 들어가면(오른쪽 패널 + 썸네일) 날짜와 시각 사이에서만 접힌다. */}
        <span
          className="flex flex-wrap gap-x-[4px] whitespace-nowrap"
          style={{
            fontSize: `${TYPE.size.md}px`,
            fontWeight: TYPE.weight.medium,
            lineHeight: TYPE.leading,
            letterSpacing: "-0.02em",
            color: COLOR.textSecondary,
          }}
        >
          <span suppressHydrationWarning>{date}</span>
          <span suppressHydrationWarning>{time}</span>
        </span>
      </span>
      {/* 썸네일이 있으면 체크 자리가 없다 — 그땐 썸네일의 파란 테두리가 대신한다. */}
      {active && !thumb && (
        <img
          src={`${BASE}/check.svg`}
          alt=""
          width={24}
          height={24}
          className="flex-none"
        />
      )}
    </button>
  );
}

/** 목록 맨 위 '이벤트 전체 ⌄' — 누르면 유형을 고르는 시트가 뜬다. */
export function MotionKindFilter({
  value,
  inset,
  onOpen,
}: {
  value: MotionKind;
  inset: number;
  onOpen: () => void;
}) {
  return (
    <div
      className="flex flex-none items-center"
      style={{ padding: `${SPACE.s4}px ${inset}px` }}
    >
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={onOpen}
        className="flex items-center whitespace-nowrap"
        style={{
          fontSize: `${TYPE.size.md}px`,
          fontWeight: TYPE.weight.medium,
          lineHeight: TYPE.leading,
          letterSpacing: "-0.02em",
          color: COLOR.textSecondary,
        }}
      >
        {value === "all" ? "이벤트 전체" : value}
        <img src={`${BASE}/More.svg`} alt="" width={24} height={24} />
      </button>
    </div>
  );
}

/** 유형 고르기 시트 — 다른 시트들과 같이 SheetLayer 안에 둔다. */
export function MotionKindSheet({
  open,
  value,
  onClose,
  onPick,
}: {
  open: boolean;
  value: MotionKind;
  onClose: () => void;
  onPick: (k: MotionKind) => void;
}) {
  return (
    <OptionSheet
      open={open}
      title="감지유형"
      options={[
        { key: "all", label: "이벤트 전체" },
        ...EVENT_KINDS.map((k) => ({ key: k, label: k })),
      ]}
      value={value}
      onClose={onClose}
      onPick={(k) => onPick(k as MotionKind)}
    />
  );
}

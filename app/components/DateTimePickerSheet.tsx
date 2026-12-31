"use client";

import { useEffect, useRef, useState } from "react";
import { BASE } from "../basePath";
import {
  BOTTOM_SHEET,
  BUTTON,
  COLOR,
  PRIMITIVE,
  RADIUS,
  SPACE,
  TYPE,
} from "./designTokens";
import { SHEET_INSET, useSheetBottomInset } from "./sideRail";

// ============================================================================
// '날짜, 시간 선택' 바텀시트 — 모든 안과 클라우드 이벤트 화면이 같이 쓴다
// ============================================================================
// Figma 시안 그대로다(사용자 지정 2026-12-31: "날짜 시간 바텀시트는 이거 참고해").
//   · 날짜 탭 34373:130093 — 달력. '시간 선택'을 누르면 시간 탭으로 넘어간다.
//   · 시간 탭 34373:130628 — 시 : 분 휠. '확인'을 눌러야 적용된다.
//   · 넓은 화면 36704:100513 — 폭 480 에서 멈추고 달력은 가운데("넓어져도 이런식이야").
// 예전엔 날짜·시·분을 휠 세 줄로 한 번에 골랐다.
//
// 요일은 일요일부터다 — 좁은 시안은 월요일, 넓은 시안은 일요일 시작이라 서로 달라
// 나중에 받은 넓은 쪽을 따랐다.
// ============================================================================

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const pad = (n: number) => String(n).padStart(2, "0");
const DATE_PICK_RANGE = 30; // 오늘 기준 과거 30일 (오늘 포함 31일)

/** 달력이 놓이는 폭 — 요일 7칸(44)과 그 위 월 이동 줄. 시트가 넓어져도 안 늘어난다. */
const CELL = 44;
const DOT = 30;
const MONTH_ROW_W = 320;
/** 시간 휠 한 줄 — 글자 줄높이(32×1.3) + 간격 32. */
const WHEEL_ROW = 74;
/** 시트가 놓인 화면이 이보다 낮으면 간격과 칸을 줄인다(접힘 가로 · 가로로 눕힌 폰).
 *  시안 높이는 554, 여섯 줄짜리 달이면 598 이다. 시트는 화면의 80% 까지만 쓰고
 *  (BOTTOM_SHEET.maxHeight — 예전엔 95% 였다) 넘치면 본문(달력)이 구른다. 그래서
 *  이 값 위에서도 달력이 구르는 화면이 있다(Duo · 여섯 줄 달의 S26) — 사용자가
 *  그렇게 정했다(2026-12-31: "80%로 내려"). 줄이는 건 여전히 낮은 화면에서만이다. */
const COMPACT_BELOW = 630;

const midnight = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d;
};
const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** 연·월을 한 숫자로 — 앞뒤 비교와 이동에 쓴다. */
const monthKey = (d: Date) => d.getFullYear() * 12 + d.getMonth();

type Tab = "date" | "time";

export default function DateTimePickerSheet({
  open,
  initialMs,
  onClose,
  onApply,
}: {
  open: boolean;
  initialMs: number;
  onClose: () => void;
  onApply: (ms: number) => void;
}) {
  const bottomInset = useSheetBottomInset();
  const [tab, setTab] = useState<Tab>("date");
  const [today, setToday] = useState(() => midnight(Date.now()));
  const [day, setDay] = useState(() => midnight(Date.now()));
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [hour, setHour] = useState(0);
  const [minute, setMinute] = useState(0);

  // 시트가 열린 시점의 initialMs만 한 번 사용한다. 부모의 now가 매초 갱신되며
  // initialMs가 바뀌어도 사용자가 고르던 값을 덮어쓰지 않도록 ref로 캡처.
  const initialMsRef = useRef(initialMs);
  useEffect(() => {
    initialMsRef.current = initialMs;
  });
  useEffect(() => {
    if (!open) return;
    const now = midnight(Date.now());
    const first = addDays(now, -DATE_PICK_RANGE);
    const initial = new Date(initialMsRef.current);
    // 고를 수 있는 범위 밖(미래·30일 이전)이면 가까운 끝으로 붙인다.
    const picked = midnight(
      Math.min(now.getTime(), Math.max(first.getTime(), initial.getTime())),
    );
    setTab("date");
    setToday(now);
    setDay(picked);
    setMonth(monthKey(picked));
    setHour(initial.getHours());
    setMinute(initial.getMinutes());
  }, [open]);

  // 시트가 놓인 화면 높이 — 기기 폭 규칙(layoutRules)과 무관하게, 이 시트가 다
  // 들어가는지만 본다.
  const rootRef = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() =>
      setCompact(el.clientHeight < COMPACT_BELOW),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const gap = compact ? SPACE.s12 : SPACE.s32;
  const padY = compact ? SPACE.s16 : SPACE.s20;
  const cellH = compact ? 34 : CELL;

  const firstDay = addDays(today, -DATE_PICK_RANGE);
  const canPrev = month > monthKey(firstDay);
  const canNext = month < monthKey(today);

  // 달력 칸 — 그 달 1일이 든 주의 일요일부터 말일이 든 주의 토요일까지.
  const year = Math.floor(month / 12);
  const mon = month % 12;
  const monthStart = new Date(year, mon, 1);
  const lead = monthStart.getDay();
  const daysInMonth = new Date(year, mon + 1, 0).getDate();
  const cells = Array.from(
    { length: Math.ceil((lead + daysInMonth) / 7) * 7 },
    (_, i) => addDays(monthStart, i - lead),
  );

  const handleApply = () => {
    const d = new Date(day);
    d.setHours(hour, minute, 0, 0);
    // 사용자가 오늘 날짜에서 미래 시각을 골라도 현재 시각으로 클램프
    onApply(Math.min(d.getTime(), Date.now()));
  };

  const label = {
    fontSize: `${TYPE.size.lg}px`,
    fontWeight: TYPE.weight.medium,
    lineHeight: TYPE.leading,
    letterSpacing: "-0.02em",
  } as const;

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0 z-30"
      aria-hidden={!open}
      inert={!open}
    >
      <div
        className={`absolute inset-0 transition-opacity duration-300 ease-out ${
          open ? "pointer-events-auto" : ""
        }`}
        style={{
          backgroundColor: "rgba(0,0,0,0.5)",
          opacity: open ? 1 : 0,
        }}
        onClick={onClose}
      />
      <div
        className={`absolute left-0 right-[var(--sheet-right,0px)] mx-auto flex w-full max-w-[480px] flex-col shadow-2xl transition-transform duration-300 ease-out ${
          open ? "pointer-events-auto" : ""
        }`}
        style={{
          // 시트의 기준 컨테이너(콘텐츠 컬럼)가 안드로이드 시스템 네비 위에서 끝나므로
          // bottom:0 이면 시스템 네비 바로 위에 딱 붙는다(앱 탭바는 시트가 덮어도 됨).
          bottom: 0,
          maxHeight: BOTTOM_SHEET.maxHeight,
          backgroundColor: BOTTOM_SHEET.bg,
          borderTopLeftRadius: `${BOTTOM_SHEET.radiusTop}px`,
          borderTopRightRadius: `${BOTTOM_SHEET.radiusTop}px`,
          paddingTop: `${padY}px`,
          paddingRight: SHEET_INSET,
          // 낮은 화면은 인디케이터 자리가 있으면 그 위로 8 만 띄운다.
          paddingBottom: compact
            ? `max(${padY}px, calc(${SPACE.s8}px + ${bottomInset}))`
            : `calc(${padY}px + ${bottomInset})`,
          transform: open ? "translateY(0%)" : "translateY(100%)",
          // 닫혔을 땐 그림자를 끈다: 시트 윗변이 화면 하단에 걸쳐 shadow-2xl 이
          // 화면 안쪽 하단 가장자리로 새어 올라오는 걸 막는다.
          boxShadow: open ? undefined : "none",
        }}
      >
        {/* 헤더 */}
        <div
          className="flex flex-none items-center justify-between"
          style={{ padding: `0 ${BOTTOM_SHEET.headerPaddingX}px` }}
        >
          <h2
            style={{
              fontSize: `${BOTTOM_SHEET.titleFontSize}px`,
              fontWeight: BOTTOM_SHEET.titleFontWeight,
              lineHeight: TYPE.leading,
              color: BOTTOM_SHEET.titleColor,
            }}
          >
            날짜, 시간 선택
          </h2>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="flex h-6 w-6 flex-none items-center justify-center"
          >
            <img src={`${BASE}/close.svg`} alt="" className="h-6 w-6" />
          </button>
        </div>

        {/* 날짜 | 시간 탭 */}
        <div
          role="tablist"
          aria-label="날짜, 시간 선택"
          className="flex flex-none"
          style={{ marginTop: `${gap}px`, padding: `0 ${SPACE.s24}px` }}
        >
          {(
            [
              { key: "date", text: "날짜" },
              { key: "time", text: "시간" },
            ] as const
          ).map((t) => {
            const on = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setTab(t.key)}
                className="flex flex-1 items-start justify-center"
                style={{
                  ...label,
                  height: "32px",
                  paddingTop: "4px",
                  fontWeight: on ? TYPE.weight.bold : TYPE.weight.medium,
                  letterSpacing: on ? 0 : label.letterSpacing,
                  color: on ? COLOR.textAccent : PRIMITIVE.gray600,
                  boxShadow: on
                    ? `inset 0 -2px 0 ${PRIMITIVE.blue400}`
                    : `inset 0 -1px 0 ${PRIMITIVE.gray200}`,
                }}
              >
                {t.text}
              </button>
            );
          })}
        </div>

        {/* 본문 — 세로가 모자라면 여기만 구른다. 헤더·탭·버튼은 늘 보인다. */}
        <div
          className="min-h-0 overflow-y-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ marginTop: `${gap}px` }}
        >
          {tab === "date" ? (
            <div
              className="flex flex-col items-center"
              style={{ padding: `0 ${SPACE.s24}px` }}
            >
              <div
                className="flex w-full flex-none items-center justify-between"
                style={{ height: "32px", maxWidth: `${MONTH_ROW_W}px` }}
              >
                <MonthArrow
                  dir="prev"
                  disabled={!canPrev}
                  onClick={() => setMonth(month - 1)}
                />
                <span
                  aria-live="polite"
                  style={{
                    fontSize: `${TYPE.size.x3l}px`,
                    fontWeight: TYPE.weight.bold,
                    lineHeight: TYPE.leading,
                    color: BOTTOM_SHEET.titleColor,
                  }}
                >
                  {year}.{pad(mon + 1)}
                </span>
                <MonthArrow
                  dir="next"
                  disabled={!canNext}
                  onClick={() => setMonth(month + 1)}
                />
              </div>
              <div
                className="grid flex-none"
                style={{
                  marginTop: `${compact ? SPACE.s4 : SPACE.s16}px`,
                  gridTemplateColumns: `repeat(7, ${CELL}px)`,
                  gridAutoRows: `${cellH}px`,
                }}
              >
                {WEEKDAYS.map((w) => (
                  <span
                    key={w}
                    className="flex items-center justify-center"
                    style={{ ...label, color: COLOR.textSecondary }}
                  >
                    {w}
                  </span>
                ))}
                {cells.map((d) => {
                  const inMonth = d.getMonth() === mon;
                  const isToday = d.getTime() === today.getTime();
                  // 녹화가 있어 고를 수 있는 날 — 시안의 옅은 파랑 칸.
                  const pickable = inMonth && d >= firstDay && d <= today;
                  const on = inMonth && d.getTime() === day.getTime();
                  return (
                    <button
                      key={d.getTime()}
                      type="button"
                      disabled={!pickable}
                      aria-pressed={on}
                      aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일`}
                      onClick={() => setDay(d)}
                      className="flex items-center justify-center"
                    >
                      <span
                        className="flex items-center justify-center"
                        style={{
                          ...label,
                          width: `${DOT}px`,
                          height: `${DOT}px`,
                          borderRadius: `${RADIUS.full}px`,
                          backgroundColor: on
                            ? PRIMITIVE.blue400
                            : pickable && !isToday
                              ? PRIMITIVE.blue50
                              : undefined,
                          border:
                            isToday && inMonth
                              ? `1px solid ${PRIMITIVE.blue400}`
                              : undefined,
                          color: on
                            ? COLOR.textOnAccent
                            : !inMonth
                              ? PRIMITIVE.gray300
                              : isToday
                                ? COLOR.textAccent
                                : COLOR.textSecondary,
                        }}
                      >
                        {d.getDate()}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div
              className="relative flex justify-center"
              style={{
                gap: `${SPACE.s32}px`,
                // 시안의 위아래 여백 40 은 글자 기준이라, 줄 높이(74)에 이미 든
                // 16 을 뺀다.
                padding: compact ? 0 : `${SPACE.s24}px 0`,
              }}
            >
              <Wheel label="시" count={24} value={hour} onChange={setHour} />
              <div
                aria-hidden
                className="flex flex-col"
                style={{ fontSize: `${TYPE.size.x4l}px`, color: COLOR.textAccent }}
              >
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="flex items-center justify-center"
                    style={{ width: "10px", height: `${WHEEL_ROW}px` }}
                  >
                    :
                  </span>
                ))}
              </div>
              <Wheel
                label="분"
                count={60}
                value={minute}
                onChange={setMinute}
                format={pad}
              />
              {/* 위아래 줄을 흐리게 — 시안의 그라데이션 덮개. 휠 위에 고정돼 있어
                  굴러 들어오는 숫자가 가운데에서만 또렷하다. */}
              {(["top", "bottom"] as const).map((side) => (
                <div
                  key={side}
                  className="pointer-events-none absolute inset-x-0"
                  style={{
                    [side]: compact ? 0 : `${SPACE.s24}px`,
                    height: `${WHEEL_ROW - 7}px`,
                    background: `linear-gradient(to ${side}, rgba(255,255,255,0) 0%, rgba(255,255,255,0.7) 31%, rgba(255,255,255,0.9) 67%)`,
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* 취소 | 시간 선택(날짜 탭) · 확인(시간 탭) */}
        <div
          className="flex flex-none"
          style={{
            marginTop: `${gap}px`,
            padding: `0 ${SPACE.s20}px`,
            gap: `${SPACE.s8}px`,
          }}
        >
          {(
            [
              { text: "취소", look: BUTTON.secondary, onClick: onClose },
              tab === "date"
                ? {
                    text: "시간 선택",
                    look: BUTTON.primary,
                    onClick: () => setTab("time"),
                  }
                : { text: "확인", look: BUTTON.primary, onClick: handleApply },
            ] as const
          ).map((b) => (
            <button
              key={b.text}
              type="button"
              onClick={b.onClick}
              className="flex-1"
              style={{
                ...label,
                height: `${BUTTON.height}px`,
                borderRadius: `${BUTTON.radiusToken}px`,
                border: `1px solid ${b.look.border}`,
                backgroundColor: b.look.bg,
                color: b.look.label,
              }}
            >
              {b.text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function MonthArrow({
  dir,
  disabled,
  onClick,
}: {
  dir: "prev" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={dir === "prev" ? "이전 달" : "다음 달"}
      disabled={disabled}
      onClick={onClick}
      className="flex h-6 w-6 items-center justify-center"
      style={{ opacity: disabled ? 0.3 : 1 }}
    >
      <img
        src={`${BASE}/More.svg`}
        alt=""
        className="h-6 w-6"
        style={{ transform: `rotate(${dir === "prev" ? 90 : -90}deg)` }}
      />
    </button>
  );
}

/** 끝없이 도는 숫자 휠(59 다음 00). 같은 목록을 세 벌 깔고 가운데 벌에서 시작해,
 *  멈출 때마다 같은 숫자의 가운데 벌 자리로 조용히 옮긴다. */
function Wheel({
  label,
  count,
  value,
  onChange,
  format = String,
}: {
  label: string;
  count: number;
  value: number;
  onChange: (v: number) => void;
  format?: (n: number) => string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const settleRef = useRef(0);
  const valueRef = useRef(value);

  // 뜰 때 한 번만 자리를 잡는다 — 이후엔 스크롤이 값을 정한다(시간 탭을 열 때마다
  // 새로 뜬다).
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = (count + valueRef.current) * WHEEL_ROW;
    return () => window.clearTimeout(settleRef.current);
  }, [count]);

  const handleScroll = () => {
    const el = ref.current;
    if (!el) return;
    const v = Math.round(el.scrollTop / WHEEL_ROW) % count;
    if (v !== valueRef.current) {
      valueRef.current = v;
      onChange(v);
    }
    window.clearTimeout(settleRef.current);
    settleRef.current = window.setTimeout(() => {
      const i = Math.round(el.scrollTop / WHEEL_ROW);
      if (i < count || i >= count * 2) el.scrollTop = (count + (i % count)) * WHEEL_ROW;
    }, 160);
  };

  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      onScroll={handleScroll}
      className="flex-none [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={{
        width: "56px",
        height: `${WHEEL_ROW * 3}px`,
        overflowY: "scroll",
        overscrollBehavior: "contain",
        scrollSnapType: "y mandatory",
        fontSize: `${TYPE.size.x4l}px`,
        fontWeight: TYPE.weight.regular,
        color: COLOR.textAccent,
      }}
    >
      {/* 위아래 한 줄씩 비워 첫 줄도 가운데로 올 수 있게 한다. */}
      <div style={{ height: `${WHEEL_ROW}px` }} />
      {Array.from({ length: count * 3 }, (_, i) => (
        <div
          key={i}
          role="option"
          aria-selected={i === count + value}
          aria-hidden={i < count || i >= count * 2}
          onClick={() =>
            ref.current?.scrollTo({ top: i * WHEEL_ROW, behavior: "smooth" })
          }
          className="flex cursor-pointer items-center justify-center leading-none"
          style={{ height: `${WHEEL_ROW}px`, scrollSnapAlign: "center" }}
        >
          {format(i % count)}
        </div>
      ))}
      <div style={{ height: `${WHEEL_ROW}px` }} />
    </div>
  );
}

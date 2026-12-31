// ============================================================================
// 기기(해상도) 프리셋 — 좌측 패널 · 상단 칩 · 비교 자리가 같이 쓴다
// ============================================================================
// 원래는 DesktopVariantNav 안에 있던 목록이다. 비교하기에서 자리마다 해상도를
// 따로 고를 수 있게 되면서(사용자 요청 2026-08-25) 패널 밖에서도 같은 목록을
// 봐야 해서 여기로 옮겼다 — 목록이 둘로 갈라지면 "패널엔 있는데 비교 칩엔 없는
// 기기"가 생긴다.
//
// w/h 는 앱 프레임(px), 목업은 사방 m 만큼 크게 잡힌다.
// r = 바깥 베젤 라운드(px). 360 은 SVG 목업 rx=45 에 맞춘 값.
// m = 베젤과 화면 사이 사방 간격(px). 트라이폴드 30 · iPhone Duo 18/21, 나머지는 10.
// 이름 없는 폭(480/620)은 위, 실기기 이름이 붙은 것들은 아래에 디바이스별로
// 묶어서(같은 기기의 접힘/펼침은 인접) 배치한다.
// chip 은 상단 칩 줄에 쓰는 짧은 이름 — 열 개가 한 줄에 들어가야 해서
// 좌측 패널의 긴 라벨(label+sub)을 그대로 못 쓴다.
// ============================================================================

/** 카메라 구멍 위치(globals.css 의 data-punch). corner = 오른쪽 위 모서리(iPhone Duo
 *  접힘), none = 안 보임(Duo 펼침 — 화면 밑 카메라라 켤 때만 드러난다). */
export type PunchKind = "center" | "fold8" | "trifold" | "corner" | "none";

/** 상태바·탭바가 오른쪽 레일로 서는 때(sideRail.tsx). always = 늘(Duo 접힘),
 *  wide = 가로로 들었을 때만(Duo 펼침). */
export type RailKind = "always" | "wide";

export type DevicePreset = {
  w: number;
  h: number;
  r: number;
  m: number;
  label: string;
  sub: string;
  chip: string;
  /** 힌지 쪽 라운드(px). 접으면 한쪽 변이 힌지라 좌우 라운드가 다른 기기만 적는다 —
   *  세로에서 왼쪽 위아래가 이 값, 오른쪽 위아래가 r 이다(눕히면 아래 변으로 간다). */
  rHinge?: number;
  /** 화면 라운드(px) — 실측값이 있는 기기만. 안 적으면 바깥 라운드에서 7 을 뺀다. */
  rs?: number;
  /** 힌지 쪽 화면 라운드. 안 적으면 rs 와 같다(rHinge 가 있으면 거기서 7 을 뺀다). */
  rsHinge?: number;
  /** 카메라 구멍 위치. 안 적으면 폭 구간으로 정한다(punchFor). */
  punch?: PunchKind;
  /** 오른쪽 레일. iPhone Duo 만 적는다. */
  rail?: RailKind;
  /** 실기기 몸체 가로(mm) — '실제 사이즈로 보기'에서 목업을 실물 크기로 그릴 때
   *  쓴다. 목업 바깥 윤곽(w + 2·m)이 이 폭이 되도록 배율을 잡으므로, 화면이
   *  아니라 **몸체(베젤 포함)** 치수를 넣는다.
   *
   *  뷰포트 px 로는 물리 크기를 알 수 없어서 따로 적는다 — 기기마다 1 CSS px
   *  의 물리 길이가 다르기 때문이다(폴드 접힘·펼침이 그 예다: 뷰포트는 476 대
   *  933 이지만 몸체 세로는 둘 다 같다).
   *  안 적으면 DeviceScaler 의 폭 구간표(PHYS_ANCHORS)로 근사한다. */
  mm?: number;
  /** 실기기 몸체 세로(mm). **적으면 배율을 이쪽으로 잡는다** — 가로가 아니라.
   *
   *  폴드 때문이다. 접힘·펼침은 몸체 세로가 같은데(123.9), 가로를 기준으로
   *  잡으면 세로가 뷰포트 비율로 딸려와 127.5 vs 122.6 으로 갈렸다
   *  (사용자 지적 2026-09-04: "폴드8 펼침이랑 접힘이랑 왜 물리적 사이즈가 달라?"
   *  → "물리사이즈는 같잖아"). 같아야 하는 쪽을 기준으로 삼는다.
   *
   *  가로·세로를 둘 다 정확히 맞출 수는 없다 — 뷰포트 비율과 몸체 비율이 다르다.
   *  뷰포트 세로가 브라우저 주소창·시스템 바를 뺀 값이라서다. 그래서 한 축만
   *  기준이 되고 다른 축은 1~3% 어긋난다(목업을 늘리면 화면 안이 왜곡되므로
   *  배율은 가로·세로 같은 값을 쓴다). */
  mmH?: number;
  /** iPhone Duo 의 자세 — 둘 사이를 오갈 때 접고 펴는 전환을 보여준다(duoFold.ts). */
  duo?: "folded" | "open";
  /** Z Fold 8 의 자세 — Duo 처럼 접고 펴는 전환을 보여준다(사용자 요청 2026-12-31).
   *  duo 와 따로 둔다: 몸체 두께가 달라 전환이 서로 다르다(duoFold.ts 의 BODIES). */
  zfold?: "folded" | "open";
};

/** 접고 펴는 전환이 그릴 몸체(duoFold.ts 의 BODIES). */
export type FoldBody = "duo" | "zfold8";
/** 접는 기기면 어느 몸체의 어느 자세인가. 같은 몸체의 접힘 ↔ 펼침끼리만 전환한다. */
export const presetFold = (
  d?: DevicePreset,
): { body: FoldBody; pose: "folded" | "open" } | null =>
  d?.duo
    ? { body: "duo", pose: d.duo }
    : d?.zfold
      ? { body: "zfold8", pose: d.zfold }
      : null;

export const DEVICES: DevicePreset[] = [
  {
    w: 360, h: 780, r: 45, m: 10, label: "360px", sub: "Galaxy S26",
    chip: "S26", mm: 70.5,
  },
  // 폴드 접힘·펼침은 실기기에서 잰 뷰포트다(사용자 2026-09-04). 물리적 높이는
  // 커버·내부 화면이 같은데(둘 다 123.9mm) 밀도가 달라 CSS px 높이는 752 vs 704
  // 로 갈린다 — 다른 프리셋처럼 S26(360×780)에서 비례로 키운 값이 아니다.
  // 그래서 둘의 높이가 다른 게 맞다(예전 값 405×648 · 864×648 은 둘 다 648 이었다).
  // 몸체 치수(사용자 제공): 접힘 81.9×123.9mm · 펼침 161.4×123.9mm.
  {
    w: 476, h: 752, r: 13, m: 10, label: "476px", sub: "Z Fold 8(접힘)",
    chip: "폴드 접힘", mm: 81.9, mmH: 123.9, zfold: "folded",
  },
  {
    w: 933, h: 704, r: 13, m: 10, label: "933px", sub: "Z Fold 8(펼침)",
    chip: "폴드 펼침", mm: 161.4, mmH: 123.9, zfold: "open",
  },
  {
    // 몸체 치수(삼성 사양, 펼침): 143.2×158.4mm.
    w: 750, h: 832, r: 13, m: 10, label: "750px", sub: "Z Fold 8 울트라",
    chip: "울트라", mm: 143.2, mmH: 158.4,
  },
  {
    // 몸체 치수(삼성 사양, 펼침): 214.1×159.2mm.
    w: 1080, h: 792, r: 13, m: 30, label: "1080px", sub: "Z TriFold",
    chip: "트라이폴드", mm: 214.1, mmH: 159.2,
  },
  // iPhone Duo — 폴드와 달리 뷰포트가 아니라 화면 전체 포인트다(iOS 는 safe area 로
  // 뺀다). 접힘은 패널 1398×2034 ÷ 3 = 466×678. 펼침은 패널(2670×1878) ÷ 3 =
  // 890×626 이 **아니다** — 951×669 로 그린 뒤 패널에 맞춰 줄인다(옛 Plus 와 같은
  // 방식). App Store 스크린샷 규격 2853×2007 과 애플 디자인 키트가 이 값이고,
  // 1pt 의 물리 크기도 이래야 안팎이 0.166mm 로 같다.
  // 몸체 치수(애플 사양): 접힘 84.1×117.8mm · 펼침 164.6×117.8mm.
  // 화면 라운드(rs)는 Xcode 27.1 기기 정보 값이다: 접힘은 힌지 쪽(왼쪽 위아래) 8 ·
  // 반대쪽 59, 펼침은 넷 다 55. 바깥 라운드는 공개 수치가 없어 화면 라운드 + 베젤로
  // 낸다 — 접힘 59+18=77(12.8mm), 펼침 55+21=76(12.6mm). 같은 몸체 모서리인데 따로
  // 내도 맞아떨어진다. 힌지 쪽 바깥만 사용자 지정 12(2026-12-30)다.
  // 베젤(m)은 공통 10 이 아니라 실물 두께다(사용자 지정 2026-12-30) — 10 이면
  // 실제 사이즈에서 화면이 실물보다 2~3% 커졌다. 이 값이면 화면은 0.5% 안,
  // 몸체 폭은 접힘 -1.5% · 펼침 0% 로 맞는다.
  {
    w: 466, h: 678, r: 77, rHinge: 12, rs: 59, rsHinge: 8, m: 18, label: "466px", sub: "iPhone Duo(접힘)",
    chip: "Duo 접힘", mm: 84.1, mmH: 117.8, punch: "corner", rail: "always", duo: "folded",
  },
  {
    w: 951, h: 669, r: 76, rs: 55, m: 21, label: "951px", sub: "iPhone Duo(펼침)",
    chip: "Duo 펼침", mm: 164.6, mmH: 117.8, punch: "none", rail: "wide", duo: "open",
  },
  // 기기 이름 없는 360×780 — 맨 아래, 바로 밑의 '직접 입력' 위에 선다.
  // 예전엔 맨 위에 360 · 480 · 620 · 780 · 1080 다섯 폭이 있었다. 실기기 프리셋이
  // 다 생겨 480 · 620 · 780 · 1080 은 지우고, 360 만 Custom 으로 이름을 바꿔 Duo
  // 아래로 내렸다(사용자 지정 2026-12-31).
  { w: 360, h: 780, r: 45, m: 10, label: "Custom", sub: "", chip: "Custom" },
];

/** 최초 표시 기본 프리셋 — Galaxy S26(목록 맨 위). 크기는 Custom 과 같은 360×780
 *  이지만 처음 들어왔을 땐 실기기가 골라져 있어야 한다(사용자 지정 2026-12-31:
 *  "최초로 진입했을 때는 Galaxy S26 으로 선택되게"). */
export const DEFAULT_PRESET = DEVICES.findIndex((d) => d.sub === "Galaxy S26");

/** 이 기기의 '1dp 가 몇 mm 인가'. 몸체 세로를 아는 기기는 세로를 기준으로 잡고
 *  (mmH 주석 참고), 아니면 가로를 쓴다. 둘 다 없으면 0 — 그때는 DeviceScaler 가
 *  폭 구간표로 근사한다. */
export const presetMmPerDp = (d: DevicePreset) =>
  d.mmH ? d.mmH / (d.h + d.m * 2) : d.mm ? d.mm / (d.w + d.m * 2) : 0;

/** 좌측 패널·툴팁에 쓰는 한 줄 이름 — "Z Fold 8(펼침) · 161.4mm · 933×704".
 *  실기기 크기를 아는 프리셋은 그걸 먼저 쓰고 뷰포트를 뒤에 붙인다. */
export const presetSize = (d: DevicePreset) =>
  d.mm && d.mmH ? `${d.mm}×${d.mmH}mm` : d.mm ? `${d.mm}mm` : null;

export const presetName = (d: DevicePreset) => {
  const phys = presetSize(d);
  const size = phys ? `${phys} · ${d.w}×${d.h}` : d.label;
  return d.sub ? `${d.sub} · ${size}` : size;
};

/** 펀치홀 카메라 위치 — 실기기처럼 폭 구간으로 갈린다(globals.css 가 참조). */
export const punchFor = (w: number): PunchKind =>
  w >= 1080 ? "trifold" : w >= 864 ? "fold8" : "center";

/** 프리셋의 카메라 구멍 위치 — 기기가 따로 정했으면 그것, 아니면 폭 구간. */
export const presetPunch = (d: DevicePreset): PunchKind =>
  d.punch ?? punchFor(d.w);

/** 프리셋의 라운드 네 값(px) — 바깥/화면 × 보통/힌지 쪽. 시안과 비교 자리가 같이 쓴다. */
export const presetRadii = (d: DevicePreset) => {
  const hinge = d.rHinge ?? d.r;
  const screen = d.rs ?? d.r - 7;
  return {
    outer: d.r,
    outerHinge: hinge,
    screen,
    screenHinge: d.rsHinge ?? (d.rHinge === undefined ? screen : hinge - 7),
  };
};

// ============================================================================
// 실제 iPhone Duo 인가 · 오른쪽 띠를 가릴 것인가
// ============================================================================
// sideRail(탭 자리)과 deviceRotate(상태바 색)가 같이 쓴다 — 둘이 서로를 import 하지
// 않게 따로 뺐다.
// ============================================================================

export const near = (v: number, t: number) => Math.abs(v - t) <= 8;

// 한 번 Duo 로 판정되면 이 기기에선 계속 Duo 다. 화면 크기 보고가 자세(접힘·펼침)에
// 따라 달라질 수 있어, 그때마다 다시 판정하면 어떤 자세에선 Duo 가 아닌 걸로 떨어진다.
const DUO_KEY = "s1-real-duo";

export function isRealDuo(): boolean {
  const ua = navigator.userAgent;
  const ios =
    /iphone/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (!ios) return false;
  try {
    if (window.localStorage.getItem(DUO_KEY) === "1") return true;
  } catch {}
  const a = Math.min(window.screen.width, window.screen.height);
  const b = Math.max(window.screen.width, window.screen.height);
  const duo = (near(a, 466) && near(b, 678)) || (near(a, 669) && near(b, 951));
  if (duo) {
    try {
      window.localStorage.setItem(DUO_KEY, "1");
    } catch {}
  }
  return duo;
}

/** 실제 Duo 에서 오른쪽 띠(시계·와이파이)를 검게 칠해 가릴 것인가.
 *
 *  그 띠는 웹 바깥이라 웹이 못 그리고 못 지운다(계기판: inner=867×669, 안전 영역
 *  오른쪽 0, requestFullscreen 없음). 다만 iOS 는 띠를 **페이지 배경색**으로 칠하고
 *  시계·와이파이는 어두운 색 그대로라, 배경이 검으면 안 보인다 — 확대(검은 화면)에서
 *  사라지는 게 그래서다(사용자 실기기 2026-12-30: "확대하면 사라져"). 사용자가 평소
 *  화면에서도 안 보이길 원해("안보이게 해줘", "가리던가") 늘 검게 칠한다.
 *
 *  펼침 세로는 뺀다 — 거긴 띠가 없고 상태바가 위에 얹힌다. 검게 하면 흰 화면 위
 *  시계까지 따라 바뀔 수 있다. */
export function hideDuoStrip(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia !== "function") return false;
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) return false;
  if (!isRealDuo()) return false;
  const unfoldedPortrait =
    window.innerHeight > window.innerWidth && window.innerWidth > 600;
  return !unfoldedPortrait;
}

// ============================================================================
// 실제 iPhone Duo 인가
// ============================================================================
// sideRail 이 쓴다. 판정은 화면 크기 보고에 기대므로 한 번 맞으면 기억해 둔다.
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

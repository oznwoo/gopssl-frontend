// JWT payload를 읽기만 한다 (서명 검증은 서버 몫). 해독할 수 없으면 null
export const decodeJwtPayload = (token) => {
  try {
    const payload = String(token).split(".")[1];
    if (!payload || typeof atob !== "function") return null;
    // base64url → base64
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch (e) {
    return null;
  }
};

// 앱 시작 시 저장된 액세스 토큰이 이미 만료됐는지 (만료됐으면 화면을 열기 전에 먼저 갱신한다).
// 판단할 수 없으면 false: 그대로 쓰고, 첫 요청이 401을 받으면 그때 갱신한다.
export const isAccessTokenExpired = (token, nowMs = Date.now()) => {
  const payload = decodeJwtPayload(token);
  if (!payload) return false;
  // exp는 초 단위 Unix 시각. 만료 직전 토큰은 화면을 여는 사이 만료될 수 있어 여유(5초)를 두고 미리 갱신한다.
  // exp가 없거나 숫자가 아니면 판단할 수 없으므로 false (첫 요청의 401에서 갱신)
  const SKEW_MS = 5000;
  if (typeof payload.exp !== "number") return false;
  return nowMs + SKEW_MS >= payload.exp * 1000;
};

// 한국 날짜(KST, UTC+9) 문자열 "YYYY-MM-DD".
// 기기 시간대와 상관없이 같은 값이 나오도록 UTC에 9시간을 더해 UTC 기준으로 읽는다
// (한국은 서머타임이 없어 항상 +9).
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export const kstDateString = (now = new Date()) =>
  new Date(now.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);

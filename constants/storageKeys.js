// AsyncStorage 키 모음. 로그아웃 정리(utils/session.js)와 읽고 쓰는 곳이 같은 이름을 쓰도록 한곳에 둔다.

// 원장 정보 (로그인 유지 시 저장)
export const USER_KEY = "user";

// 손님 목록 캐시
export const CUSTOMER_CACHE_KEY = "customers_cache";

// 어제 리포트를 마지막으로 본 날짜 (계정별)
export const lastReportDateKey = (userId) => `@lastReportDate_${userId}`;

// 피드백 배너를 숨긴 KST 날짜 (계정별). 로그아웃·계정 전환 시 지운다
export const feedbackHiddenDateKey = (userId) => `@feedbackHiddenDate_${userId}`;

// 업데이트 배너 X를 누른 KST 날짜 (계정별). 로그아웃·계정 전환 시 지운다
export const appUpdateHiddenDateKey = (userId) =>
  `@appUpdateHiddenDate_${userId}`;

// 의견 보내기 개인정보 수집·이용 동의 체크 상태 (계정별). 로그아웃·계정 전환 시 지운다
export const feedbackConsentKey = (userId) => `@feedbackConsent_${userId}`;

// 리프레시 토큰 — SecureStore 전용 키 (AsyncStorage에 저장 금지). utils/tokenStorage.js만 쓴다
export const REFRESH_TOKEN_KEY = "refresh_token";

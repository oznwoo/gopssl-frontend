// AsyncStorage 키 모음. 로그아웃 정리(utils/session.js)와 읽고 쓰는 곳이 같은 이름을 쓰도록 한곳에 둔다.

// 원장 정보 (로그인 유지 시 저장)
export const USER_KEY = "user";

// 손님 목록 캐시
export const CUSTOMER_CACHE_KEY = "customers_cache";

// 어제 리포트를 마지막으로 본 날짜 (계정별)
export const lastReportDateKey = (userId) => `@lastReportDate_${userId}`;

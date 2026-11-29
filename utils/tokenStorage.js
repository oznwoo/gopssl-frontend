import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { REFRESH_TOKEN_KEY } from "../constants/storageKeys";

// JWT 액세스 토큰과 리프레시 토큰은 SecureStore(iOS Keychain / Android Keystore)에만 저장한다.
// "user", "@viewedOnboarding", 고객 캐시는 비밀값이 아니므로 AsyncStorage 유지.
const TOKEN_KEY = "token";
// 구버전 앱이 AsyncStorage에 평문으로 저장하던 키 (1회 마이그레이션 대상)
const LEGACY_TOKEN_KEY = "token";

const readLegacyToken = async () => {
  try {
    return await AsyncStorage.getItem(LEGACY_TOKEN_KEY);
  } catch (e) {
    return null;
  }
};

const removeLegacyToken = async () => {
  try {
    await AsyncStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch (e) {
    // 다음 getToken에서 다시 정리된다
  }
};

export const getToken = async () => {
  let secureToken = null;
  try {
    secureToken = await SecureStore.getItemAsync(TOKEN_KEY);
  } catch (e) {
    // 읽기 실패 시 구버전 값이라도 반환해 로그아웃을 막는다 (삭제는 하지 않음)
    console.log("SecureStore 읽기 실패:", e?.message);
    return await readLegacyToken();
  }
  if (secureToken) {
    // 이전 마이그레이션에서 평문 사본 삭제가 실패했을 수 있으므로 매번 정리 재시도
    await removeLegacyToken();
    return secureToken;
  }

  // 1회 마이그레이션: AsyncStorage → SecureStore
  const legacyToken = await readLegacyToken();
  if (!legacyToken) return null;

  try {
    await SecureStore.setItemAsync(TOKEN_KEY, legacyToken);
  } catch (e) {
    // 저장 실패 시 AsyncStorage 값을 지우지 않는다 (기존 사용자 로그아웃 방지 최우선)
    console.log("토큰 마이그레이션 실패:", e?.message);
    return legacyToken;
  }

  // SecureStore 저장이 성공한 뒤에만 평문 사본 삭제
  await removeLegacyToken();
  return legacyToken;
};

// 토큰 저장·삭제를 부른 순서대로 하나씩 실행한다.
// 갱신이 시작한 저장이 로그아웃의 삭제보다 늦게 끝나 토큰이 되살아나지 않게 한다.
let tokenWriteQueue = Promise.resolve();
const serializeTokenWrite = (fn) => {
  const run = tokenWriteQueue.then(fn);
  tokenWriteQueue = run.catch(() => {});
  return run;
};

// 이번 로그인을 기기에 저장하는지 ("로그인 유지"). 끄고 로그인하면 두 토큰 모두 메모리에만 두고,
// 앱을 끄면 다시 로그인한다. 앱 시작 시 저장된 토큰으로 복구한 경우는 저장 모드(true)다.
let persistSession = true;
// 현재 리프레시 토큰 (저장 모드여도 최신 값을 여기 둔다). 아래 큐 안에서만 바꾼다.
let memoryRefreshToken = null;

// 로그인·가입·갱신 뒤 토큰을 저장한다. persist를 생략하면 지금 로그인의 저장 모드를 따른다 (갱신).
// 리프레시 토큰은 서버가 회전시키므로 갱신 응답의 새 토큰으로 반드시 바꿔 저장해야 한다.
export const saveTokens = ({ accessToken, refreshToken, persist }) =>
  serializeTokenWrite(async () => {
    if (persist !== undefined) persistSession = persist;
    memoryRefreshToken = refreshToken ?? null;
    if (persistSession) {
      // 리프레시 토큰을 먼저 저장한다. 두 저장 사이에 앱이 꺼져도 "옛 액세스 + 새 리프레시"가 남아
      // 다음 갱신으로 복구된다. (반대 순서면 이미 회전된 옛 리프레시가 남아 재사용 판정 → 로그인 끊김)
      if (refreshToken) {
        await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
      } else {
        await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
      }
      await SecureStore.setItemAsync(TOKEN_KEY, accessToken);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
    }
    // 새 토큰이 안전하게 저장됐으니 남아 있을 수 있는 평문 사본 정리
    await removeLegacyToken();
  });

// 현재 리프레시 토큰. 저장 순서 큐를 거쳐 읽으므로 진행 중인 저장·삭제가 끝난 뒤의 값이다.
// 없으면 null (이 버전 이전에 로그인했거나 로그아웃됨).
// SecureStore 읽기 실패는 null이 아니라 에러로 던진다: "토큰 없음"(= 거절 → 기기 정리)으로 착각하지 않고
// 네트워크 오류처럼 키를 남겨 다음에 다시 시도하게 한다
export const getRefreshToken = () =>
  serializeTokenWrite(async () => {
    if (memoryRefreshToken) return memoryRefreshToken;
    if (!persistSession) return null;
    memoryRefreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    return memoryRefreshToken;
  });

// 액세스·리프레시 토큰을 모두 지운다 (메모리 포함). 로그아웃 정리가 쓴다
export const removeToken = () =>
  serializeTokenWrite(async () => {
    memoryRefreshToken = null;
    // 하나가 실패해도 다른 하나는 지운다
    const results = await Promise.allSettled([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    ]);
    // 평문 사본이 남아 있으면 다음 getToken에서 마이그레이션되어 다시 로그인되므로 함께 삭제.
    // SecureStore 삭제가 실패해도 시도한다 (실패는 그대로 호출한 쪽에 전달)
    await removeLegacyToken();
    const failed = results.find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
  });

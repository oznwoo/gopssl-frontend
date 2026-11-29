import AsyncStorage from "@react-native-async-storage/async-storage";
import { store } from "../store/store";
import { logout } from "../store/authSlice";
import { setCustomers } from "../store/customerSlice";
import { removeToken } from "./tokenStorage";
import {
  USER_KEY,
  CUSTOMER_CACHE_KEY,
  lastReportDateKey,
} from "../constants/storageKeys";

// constants/baseURL.js(axios 인스턴스)와 actions/authActions.js가 같이 쓰는 로그아웃 정리.
// authActions → baseURL 의존이 있어서 baseURL이 authActions를 import하면 순환 참조가 되므로 따로 둔다.

// 세션 세대 번호. 로그인으로 세션이 시작되거나 로그아웃으로 끝날 때마다 바뀐다.
// 토큰 갱신은 요청할 때 번호를 기억해 두고, 응답이 왔을 때 번호가 달라졌으면 결과(성공·실패)를 버린다.
// → 지난 세션의 늦은 갱신 성공이 로그아웃을 되돌리거나, 늦은 갱신 실패가 새 세션을 지우지 않게 한다.
let sessionEpoch = 0;

export const getSessionEpoch = () => sessionEpoch;
export const isCurrentSession = (epoch) => epoch === sessionEpoch;
// 로그인 직전(새 세션 시작)과 로그아웃 시작(세션 끝)에 부른다
export const startNewSessionEpoch = () => {
  sessionEpoch += 1;
};

const readStoredUserId = async () => {
  try {
    return JSON.parse(await AsyncStorage.getItem(USER_KEY))?.id ?? null;
  } catch (e) {
    return null;
  }
};

// 기기에 남은 로그인 흔적(토큰·가게 정보·고객 캐시·리포트 날짜)을 지우고 Redux를 로그아웃 상태로 만든다.
// 로그아웃·회원 탈퇴·토큰 갱신 거절(401/403)이 같이 쓴다. 여러 번 불려도 안전하다(멱등).
// - 한 항목 삭제가 실패해도 나머지는 계속 지우고, 화면은 항상 로그인 화면으로 보낸다
// - Redux 로그아웃을 저장소 삭제보다 먼저 해서, 늦게 온 손님 목록 응답(getAllCustomer)이
//   token이 비었음을 보고 캐시를 다시 쓰지 않게 한다
// - @viewedOnboarding, @homeTourDone_<id>는 개인정보가 아니라 유지
export const clearLocalSession = async (dispatch = store.dispatch) => {
  // 진행 중인 토큰 갱신의 결과를 무효로 만든다 (아래 logout까지 await 없이 한 번에 실행)
  startNewSessionEpoch();
  const reduxUserId = store.getState().auth.user?.id;
  dispatch(setCustomers([]));
  dispatch(logout());

  // user 키를 지우기 전에 리포트 날짜 키에 쓸 ID를 읽어 둔다 (Redux에 없으면 저장된 user에서)
  const userId = reduxUserId ?? (await readStoredUserId());
  const storageKeys = [USER_KEY, CUSTOMER_CACHE_KEY];
  if (userId) storageKeys.push(lastReportDateKey(userId));

  const results = await Promise.allSettled([
    removeToken(),
    AsyncStorage.multiRemove(storageKeys),
  ]);
  results
    .filter((r) => r.status === "rejected")
    .forEach((r) => console.error("로컬 세션 정리 중 오류:", r.reason?.message));
};

// 서버가 토큰을 거절한 응답인지 (응답 없는 네트워크 오류·5xx는 false)
export const isAuthRejection = (error) => {
  const status = error?.response?.status;
  return status === 401 || status === 403;
};

// 토큰 갱신 실패 처리. epoch는 갱신을 요청할 때 getSessionEpoch()로 받아 둔 값.
// - 그사이 로그아웃·재로그인으로 세션이 바뀌었으면 아무것도 하지 않는다 (지난 세션의 실패)
// - 401/403: 직접 로그아웃과 같은 수준으로 기기 저장까지 정리한다
// - 그 외(네트워크 오류·5xx·저장 실패): 화면만 로그아웃하고 기기 저장은 남겨 재시작하면 복구되게 한다
export const handleRefreshFailure = async (
  error,
  epoch,
  dispatch = store.dispatch
) => {
  if (!isCurrentSession(epoch)) return;
  if (isAuthRejection(error)) {
    await clearLocalSession(dispatch);
  } else {
    startNewSessionEpoch();
    dispatch(logout());
  }
};

// 세션이 바뀌어 버린 갱신 결과. 원래 요청은 이 에러로 실패한다 (응답 없음 → 401/403 아님)
export const staleSessionError = () =>
  new Error("세션이 바뀌어 토큰 갱신 결과를 버림");

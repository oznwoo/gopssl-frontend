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

const readUserId = async () => {
  const reduxUserId = store.getState().auth.user?.id;
  if (reduxUserId) return reduxUserId;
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
  // user 키를 지우기 전에 리포트 날짜 키에 쓸 ID를 읽어 둔다
  const userId = await readUserId();
  const storageKeys = [USER_KEY, CUSTOMER_CACHE_KEY];
  if (userId) storageKeys.push(lastReportDateKey(userId));

  dispatch(setCustomers([]));
  dispatch(logout());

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

// 토큰 갱신 실패 처리.
// 401/403: 직접 로그아웃과 같은 수준으로 기기 저장까지 정리한다.
// 그 외(네트워크 오류·5xx·저장 실패): 화면만 로그아웃하고 기기 저장은 남겨 재시작하면 복구되게 한다.
export const handleRefreshFailure = async (error, dispatch = store.dispatch) => {
  if (isAuthRejection(error)) {
    await clearLocalSession(dispatch);
  } else {
    dispatch(logout());
  }
};

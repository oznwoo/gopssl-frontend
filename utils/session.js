import AsyncStorage from "@react-native-async-storage/async-storage";
import { store } from "../store/store";
import { logout } from "../store/authSlice";
import { setCustomers } from "../store/customerSlice";
import { removeToken } from "./tokenStorage";
import {
  USER_KEY,
  CUSTOMER_CACHE_KEY,
  lastReportDateKey,
  feedbackHiddenDateKey,
  feedbackConsentKey,
  appUpdateHiddenDateKey,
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

const parseUserId = (json) => {
  try {
    return JSON.parse(json)?.id ?? null;
  } catch (e) {
    return null;
  }
};

// 실패해도 나머지 정리를 계속하도록 에러를 로그로만 남긴다
const logFailure = (promise) =>
  promise.catch((e) => console.error("로컬 세션 정리 중 오류:", e?.message));

// 기기에 남은 로그인 흔적(토큰·가게 정보·고객 캐시·리포트 날짜·피드백 배너 숨김 날짜·의견 수집 동의·업데이트 배너 숨김 날짜)을 지우고 Redux를 로그아웃 상태로 만든다.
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

  // 저장소 작업은 await 없이 이 자리에서 모두 큐에 넣는다. 정리 도중 새 로그인이 끝나도
  // 그 저장(토큰·user·손님 캐시)이 이 삭제들 뒤에 실행되어 새 세션이 지워지지 않는다.
  // (토큰은 tokenStorage의 큐, AsyncStorage는 라이브러리가 호출 순서대로 처리)
  // Redux에 user가 없으면 리포트 날짜 키에 쓸 ID를 저장된 user에서 읽는다 → 삭제보다 먼저 큐에 넣음
  const storedUserJson = reduxUserId
    ? null
    : AsyncStorage.getItem(USER_KEY).catch(() => null);
  const storageKeys = [USER_KEY, CUSTOMER_CACHE_KEY];
  if (reduxUserId) {
    storageKeys.push(
      lastReportDateKey(reduxUserId),
      feedbackHiddenDateKey(reduxUserId),
      feedbackConsentKey(reduxUserId),
      appUpdateHiddenDateKey(reduxUserId)
    );
  }
  const removals = [
    logFailure(removeToken()),
    logFailure(AsyncStorage.multiRemove(storageKeys)),
  ];

  if (storedUserJson) {
    const storedUserId = parseUserId(await storedUserJson);
    // 지난 계정의 키만 지운다. 그사이 같은 계정으로 다시 로그인했다면 남긴다
    if (storedUserId && store.getState().auth.user?.id !== storedUserId) {
      removals.push(
        logFailure(
          AsyncStorage.multiRemove([
            lastReportDateKey(storedUserId),
            feedbackHiddenDateKey(storedUserId),
            feedbackConsentKey(storedUserId),
            appUpdateHiddenDateKey(storedUserId),
          ])
        )
      );
    }
  }

  await Promise.all(removals);
};

// 저장된 리프레시 토큰이 없을 때 (이 버전 이전에 로그인한 사용자). 갱신을 보내지 않고 거절과 같이 처리한다
export const NO_REFRESH_TOKEN = "NO_REFRESH_TOKEN";
export const noRefreshTokenError = () => {
  const error = new Error("저장된 리프레시 토큰이 없음");
  error.code = NO_REFRESH_TOKEN;
  return error;
};

// 서버가 토큰을 거절한 응답인지 (응답 없는 네트워크 오류·5xx는 false). 리프레시 토큰이 없는 경우도 포함
export const isAuthRejection = (error) => {
  if (error?.code === NO_REFRESH_TOKEN) return true;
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

import axios from "axios";
import { store } from "../store/store";
import { tokenRefreshed } from "../store/authSlice";
import { saveTokens, getRefreshToken } from "../utils/tokenStorage";
import { isAccessTokenExpired } from "../utils/jwt";
import {
  getSessionEpoch,
  isCurrentSession,
  isAuthRejection,
  handleRefreshFailure,
  staleSessionError,
  noRefreshTokenError,
} from "../utils/session";

export const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

// 갱신 요청이 응답 없이 오래 걸리면 네트워크 오류로 본다.
// 넉넉하게 잡는다: 서버는 회전을 끝냈는데 앱이 먼저 포기하면 이미 쓴 리프레시 토큰만 남고,
// 다음 갱신에서 재사용으로 판정돼 로그인이 끊긴다 (서버가 잠들었다 깨어나는 첫 요청이 느릴 수 있음).
// 응답 유실 자체는 앱만으로 복구할 수 없어 서버 쪽 유예 시간이 필요하다 (후속 제안)
const REFRESH_TIMEOUT_MS = 30000;

// JWT 토큰을 자동으로 포함하는 axios 인스턴스
export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// 리프레시 토큰으로 새 액세스·리프레시 토큰을 받는다.
// 401 인터셉터가 없는 기본 axios로 보내 갱신 요청이 다시 갱신을 부르지 않게 한다.
const requestNewTokens = async (epoch) => {
  try {
    const refreshToken = await getRefreshToken();
    // 이 버전 이전에 로그인한 사용자: 서버에 Bearer만으로 갱신하는 방식이 없으므로 보내지 않는다
    if (!refreshToken) throw noRefreshTokenError();

    const response = await axios.post(
      `${BASE_URL}/auth/refresh`,
      { refresh_token: refreshToken },
      { timeout: REFRESH_TIMEOUT_MS }
    );
    const { access_token: accessToken, refresh_token: newRefreshToken } =
      response.data;

    // 지난 세션의 갱신 성공은 버린다 (로그아웃을 되돌리거나 새 계정 토큰을 덮어쓰지 않게)
    if (!isCurrentSession(epoch)) throw staleSessionError();

    // 토큰만 바꾼다 (로그인·온보딩 상태는 그대로)
    store.dispatch(tokenRefreshed({ token: accessToken }));
    // 서버가 리프레시 토큰을 회전시켰으므로 새 토큰으로 교체 저장 (옛 토큰을 다시 보내면 재사용으로 판단됨)
    await saveTokens({ accessToken, refreshToken: newRefreshToken });

    // 저장을 기다리는 사이 로그아웃·재로그인했으면 이 토큰으로 원래 요청을 재시도하지 않는다
    if (!isCurrentSession(epoch)) throw staleSessionError();

    return accessToken;
  } catch (error) {
    console.log("토큰 갱신 실패:", error.response?.status ?? error.code ?? "");
    // 401/403·리프레시 토큰 없음이면 기기 저장까지 정리, 그 외에는 화면 로그아웃만 (지난 세션이면 무시)
    await handleRefreshFailure(error, epoch, store.dispatch);
    throw error;
  }
};

// 진행 중인 갱신. 같은 세션의 갱신은 한 번에 하나만 보낸다 (single-flight).
// 서버가 리프레시 토큰을 회전시키므로 동시에 두 번 보내면 두 번째가 재사용으로 판단되어 로그인이 끊긴다.
let inflightRefresh = null; // { epoch, promise }

// 새 액세스 토큰을 돌려준다. 갱신 중이면 그 결과를 같이 기다린다.
export const refreshSession = () => {
  const epoch = getSessionEpoch();
  if (inflightRefresh && inflightRefresh.epoch === epoch) {
    return inflightRefresh.promise;
  }
  const promise = requestNewTokens(epoch).finally(() => {
    if (inflightRefresh?.promise === promise) inflightRefresh = null;
  });
  inflightRefresh = { epoch, promise };
  return promise;
};

// 앱 시작 시 저장된 액세스 토큰으로 자동 로그인하기 전에 부른다.
// - 만료 전이면 그대로
// - 만료됐으면 먼저 갱신한다. 서버가 거절(401/403)했거나 리프레시 토큰이 없으면 기기가 정리되고 null
// - 네트워크 오류·5xx면 저장된 토큰을 그대로 쓴다 (화면은 열고, 첫 요청의 401에서 다시 갱신)
export const resolveStartupToken = async (storedToken) => {
  if (!isAccessTokenExpired(storedToken)) return storedToken;
  try {
    return await refreshSession();
  } catch (error) {
    if (isAuthRejection(error)) return null;
    return storedToken;
  }
};

// 요청 인터셉터: 매번 토큰을 가져와서 헤더에 추가
apiClient.interceptors.request.use(
  (config) => {
    // 요청을 처음 보낼 때의 세션 번호를 붙여 둔다 (재시도 때도 그대로 유지)
    if (config._sessionEpoch === undefined) {
      config._sessionEpoch = getSessionEpoch();
    } else if (!isCurrentSession(config._sessionEpoch)) {
      // 지난 세션의 요청을 재시도하면서 새 계정 토큰이 붙지 않게 보내지 않는다
      return Promise.reject(staleSessionError());
    }

    const state = store.getState();
    const token = state.auth.token;

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// 응답 인터셉터: 토큰 만료 시 자동 갱신 후 원래 요청을 한 번만 재시도
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // 지난 세션에서 보낸 요청의 늦은 401은 갱신하지 않는다 (새 세션 토큰으로 갱신·재시도되지 않게)
    if (
      error.response?.status === 401 &&
      originalRequest &&
      !isCurrentSession(originalRequest._sessionEpoch)
    ) {
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        // 이 요청을 보낸 뒤에 다른 요청이 이미 갱신을 끝냈다면 갱신 없이 지금 토큰으로 재시도
        const currentToken = store.getState().auth.token;
        const sentWith = originalRequest.headers?.Authorization;
        const newToken =
          currentToken && sentWith !== `Bearer ${currentToken}`
            ? currentToken
            : await refreshSession();

        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        // 갱신 실패 처리(로그아웃·기기 정리)는 refreshSession 안에서 끝났다
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);

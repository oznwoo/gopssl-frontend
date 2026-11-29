import axios from "axios";
import { store } from "../store/store";
import { signInSuccess } from "../store/authSlice";
import { setToken } from "../utils/tokenStorage";
import {
  getSessionEpoch,
  isCurrentSession,
  handleRefreshFailure,
  staleSessionError,
} from "../utils/session";

export const BASE_URL = process.env.EXPO_PUBLIC_BASE_URL;

// JWT 토큰을 자동으로 포함하는 axios 인스턴스
export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// 토큰 갱신 함수
const refreshToken = async () => {
  // 응답을 기다리는 사이 로그아웃·재로그인했는지 알아보려고 요청 당시 세션 번호를 기억한다
  const epoch = getSessionEpoch();
  try {
    const currentToken = store.getState().auth.token;

    // body 자리에 null을 넘겨야 headers가 config로 전달된다 (기존엔 body로 가서 항상 401)
    const response = await axios.post(`${BASE_URL}/auth/refresh`, null, {
      headers: {
        Authorization: `Bearer ${currentToken}`,
      },
    });

    const newToken = response.data.access_token;

    // 지난 세션의 갱신 성공은 버린다 (로그아웃을 되돌리거나 새 계정 토큰을 덮어쓰지 않게)
    if (!isCurrentSession(epoch)) throw staleSessionError();

    // Redux store 업데이트
    store.dispatch(
      signInSuccess({
        token: newToken,
        user: store.getState().auth.user,
      }),
    );

    // SecureStore 업데이트
    await setToken(newToken);

    // 저장을 기다리는 사이 로그아웃·재로그인했으면 이 토큰으로 원래 요청을 재시도하지 않는다
    if (!isCurrentSession(epoch)) throw staleSessionError();

    return newToken;
  } catch (error) {
    console.log("토큰 갱신 실패:", error.response?.status);
    // 401/403이면 기기 저장까지 정리, 그 외에는 화면 로그아웃만 (지난 세션이면 무시)
    await handleRefreshFailure(error, epoch, store.dispatch);
    throw error;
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

// 응답 인터셉터: 토큰 만료 시 자동 갱신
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
        // 토큰 갱신 시도
        const newToken = await refreshToken();

        // 원래 요청을 새 토큰으로 재시도
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        // 토큰 갱신 실패 시 로그아웃 처리
        console.log("토큰 갱신 실패");
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);

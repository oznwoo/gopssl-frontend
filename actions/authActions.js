import { apiClient, BASE_URL, refreshSession } from "../constants/baseURL";
import { signUpSuccess, signInSuccess } from "../store/authSlice";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { saveTokens, getRefreshToken } from "../utils/tokenStorage";
import { getAllCustomer } from "./customerActions";
import {
  clearLocalSession,
  startNewSessionEpoch,
  getSessionEpoch,
  isCurrentSession,
} from "../utils/session";
import axios from "axios";
import { TERMS_VERSION, PRIVACY_VERSION } from "../constants/legal";
import { describeError } from "../utils/describeError";

// 로그아웃 때 서버 폐기 요청이 화면을 붙잡지 않도록 짧게
const LOGOUT_TIMEOUT_MS = 5000;

// 토큰 갱신 액션. 401 인터셉터와 같은 갱신 함수를 쓴다 (한 번에 하나만, 실패 처리 포함)
export const refreshToken = () => {
  return async () => refreshSession();
};

// 서버(UserCreate) 필드 → 가입 폼 필드
const SIGNUP_FIELD_MAP = {
  name: "name",
  email: "email",
  password: "password",
  agree_terms: "agreeTerms",
  agree_privacy: "agreePrivacy",
  agree_over_14: "agreeOver14",
  // 버전 누락은 사용자가 고칠 수 없는 앱 문제라 약관 칸에 표시만 한다
  terms_version: "agreeTerms",
  privacy_version: "agreePrivacy",
};

// FastAPI 422 detail([{ loc: ["body", "password"], msg: "Value error, ..." }])을
// { password: "..." } 형태의 칸별 에러로 바꾼다. 같은 칸은 첫 메시지만 쓴다.
const toSignUpFieldErrors = (detail) => {
  const fieldErrors = {};
  detail.forEach((item) => {
    const field = SIGNUP_FIELD_MAP[item?.loc?.[1]];
    if (!field || fieldErrors[field]) return;
    fieldErrors[field] = String(item.msg || "").replace(/^Value error, /, "");
  });
  return fieldErrors;
};

// 회원가입 액션
// passwordConfirm은 화면에서만 쓰고 서버로 보내지 않는다.
export const signUp = ({
  name,
  email,
  password,
  agreeTerms,
  agreePrivacy,
  agreeOver14,
}) => {
  return async (dispatch) => {
    try {
      // 회원가입은 인증이 필요하지 않으므로 일반 axios 사용
      const response = await axios.post(`${BASE_URL}/auth/signup`, {
        name,
        email,
        password,
        terms_version: TERMS_VERSION,
        privacy_version: PRIVACY_VERSION,
        agree_terms: agreeTerms === true,
        agree_privacy: agreePrivacy === true,
        agree_over_14: agreeOver14 === true,
      });

      const { access_token: token, refresh_token: refreshToken } = response.data;

      // 새 세션 시작: 이전 세션에서 진행 중이던 토큰 갱신 결과는 무효
      startNewSessionEpoch();
      // 먼저 토큰을 Redux store에 저장
      dispatch(signUpSuccess({ token, user: null }));
      dispatch(getAllCustomer());
      // 가입은 지금처럼 기기에 저장한다 (리프레시 토큰은 SecureStore)
      await saveTokens({ accessToken: token, refreshToken, persist: true });

      // 토큰을 직접 헤더에 포함시켜서 사용자 정보 요청
      const headers = {
        Authorization: `Bearer ${token}`,
      };

      const userRes = await axios.get(`${BASE_URL}/users/me`, { headers });
      const user = userRes.data;

      // 사용자 정보로 Redux store 업데이트
      dispatch(signUpSuccess({ token, user }));
      await AsyncStorage.setItem("user", JSON.stringify(user));
    } catch (e) {
      // 요청 바디(비밀번호)·헤더가 섞이지 않도록 상태코드와 서버 메시지만 남긴다
      console.log("회원가입 실패:", describeError(e));

      let errorMessage = "회원가입에 실패했습니다.";
      let statusCode = null;
      let fieldErrors = null;

      if (e.response) {
        const { status, data } = e.response;
        statusCode = status;

        if (status === 400 && typeof data.detail === "string") {
          errorMessage = data.detail;
        } else if (status === 422 && Array.isArray(data.detail)) {
          fieldErrors = toSignUpFieldErrors(data.detail);
          errorMessage =
            Object.values(fieldErrors)[0] ||
            data.detail[0]?.msg ||
            errorMessage;
        } else if (typeof data?.detail === "string") {
          errorMessage = data.detail;
        }
      }

      const customError = new Error(errorMessage);
      customError.status = statusCode;
      customError.fieldErrors = fieldErrors;
      throw customError;
    }
  };
};

export const signIn = ({ email, password, rememberMe }) => {
  return async (dispatch) => {
    try {
      const params = new URLSearchParams();
      params.append("username", email);
      params.append("password", password);

      // 로그인은 인증이 필요하지 않으므로 일반 axios 사용
      const response = await axios.post(`${BASE_URL}/auth/signin`, params, {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      });

      const { access_token: token, refresh_token: refreshToken } = response.data;

      // 토큰을 직접 헤더에 포함시켜서 사용자 정보 요청
      const userRes = await axios.get(`${BASE_URL}/users/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const user = userRes.data;

      // 새 세션 시작: 이전 세션에서 진행 중이던 토큰 갱신 결과는 무효
      startNewSessionEpoch();
      // 토큰과 사용자 정보를 한 번에 Redux store에 저장
      dispatch(signInSuccess({ token, user }));
      dispatch(getAllCustomer());

      // 로그인 유지: 두 토큰을 SecureStore에 저장 / 유지 안 함: 메모리에만 두고 기기의 이전 토큰은 지움
      // (유지 안 함이어도 앱이 켜져 있는 동안은 리프레시 토큰으로 자동 갱신된다)
      await saveTokens({ accessToken: token, refreshToken, persist: !!rememberMe });
      if (rememberMe) {
        await AsyncStorage.setItem("user", JSON.stringify(user));
      } else {
        await AsyncStorage.removeItem("user");
      }
    } catch (e) {
      let errorMessage =
        "로그인에 실패했습니다. 아이디나 비밀번호를 확인해주세요.";
      let statusCode = null;

      if (e.response) {
        const { status, data } = e.response;

        statusCode = status;

        if (status === 400 && typeof data.detail === "string") {
          errorMessage = data.detail;
        } else if (status === 422 && Array.isArray(data.detail)) {
          errorMessage = data.detail[0]?.msg || errorMessage;
        }
      }

      const customError = new Error(errorMessage);
      customError.status = statusCode;
      throw customError;
    }
  };
};

// 서버에 리프레시 토큰 폐기를 요청한다 (그 로그인의 토큰 묶음만 폐기, 다른 기기는 유지).
// 인증 없이 바디만 받고 항상 200이다. 실패해도 기기 정리는 진행하므로 응답을 기다리지 않는다.
const revokeRefreshTokenOnServer = (refreshToken) => {
  axios
    .post(
      `${BASE_URL}/auth/logout`,
      { refresh_token: refreshToken },
      { timeout: LOGOUT_TIMEOUT_MS }
    )
    .catch((e) => console.log("서버 로그아웃 요청 실패:", describeError(e)));
};

// 로그아웃: 저장된 리프레시 토큰을 먼저 읽어 서버 폐기를 요청한 뒤 기기를 정리한다
// (정리가 먼저 지우면 보낼 토큰이 없다). 정리 함수는 utils/session.js (갱신 실패 경로와 공유)
export const logout = () => {
  return async (dispatch) => {
    // 토큰을 읽는 동안(저장 큐 대기) 다른 로그아웃·새 로그인이 끝났을 수 있으므로 세션 번호를 기억한다
    const epoch = getSessionEpoch();
    let refreshToken = null;
    try {
      refreshToken = await getRefreshToken();
    } catch (e) {
      // 못 읽어도 기기 정리는 한다
    }
    // 읽은 토큰은 이 세션 것이라 폐기 요청은 보내도 새 세션에 영향이 없다
    if (refreshToken) revokeRefreshTokenOnServer(refreshToken);
    // 그사이 세션이 바뀌었으면 이미 정리됐거나 새 로그인이 있었으므로 지우지 않는다 (새 세션 보호)
    if (!isCurrentSession(epoch)) return;
    await clearLocalSession(dispatch);
  };
};

// 회원 탈퇴: 서버 계정 삭제(손님·매출 등은 서버에서 CASCADE 삭제)가 성공한 뒤에만 로컬을 정리한다.
// 실패하면 에러를 던지고 로그인 상태는 그대로 둔다.
const USER_NOT_FOUND_DETAIL = "사용자가 존재하지 않습니다.";

export const deleteAccount = () => {
  return async (dispatch) => {
    try {
      await apiClient.delete("/users/me");
    } catch (e) {
      // 서버에 이미 계정이 없음 (예: 이전 요청은 삭제됐는데 응답만 못 받은 경우) → 탈퇴 완료로 본다.
      // 백엔드 get_current_user의 404 문구로만 판단한다 (주소 오류 등 다른 404는 실패로 처리)
      const alreadyDeleted =
        e.response?.status === 404 &&
        e.response?.data?.detail === USER_NOT_FOUND_DETAIL;
      if (!alreadyDeleted) {
        const customError = new Error(
          "회원 탈퇴에 실패했습니다. 잠시 후 다시 시도해주세요."
        );
        customError.status = e.response?.status ?? null;
        throw customError;
      }
    }

    await clearLocalSession(dispatch);
  };
};

import { Platform } from "react-native";
import * as Application from "expo-application";
import * as Device from "expo-device";
import { apiClient } from "../constants/baseURL";

// 서버(gopssl-backend #30)와 맞춘 제한
export const FEEDBACK_MAX_LENGTH = 2000;
const APP_VERSION_MAX_LENGTH = 50;
const DEVICE_MODEL_MAX_LENGTH = 100;

// 응답 없이 오래 걸리면 실패로 본다
export const APP_CONFIG_TIMEOUT_MS = 15000;

// 서버 설정 조회. 피드백 배너와 업데이트 안내(appUpdateActions)가 같이 쓴다
export const getAppConfig = () =>
  apiClient.get("/app-config", { timeout: APP_CONFIG_TIMEOUT_MS });

// 피드백 배너를 켤지 서버 설정을 읽는다.
// 실패(네트워크·404·5xx)하거나 값이 true가 아니면 false → 배너를 띄우지 않는다
export const fetchFeedbackBannerEnabled = async () => {
  try {
    const response = await getAppConfig();
    return response?.data?.feedback_banner_enabled === true;
  } catch (e) {
    console.log("앱 설정 조회 실패:", e?.response?.status ?? e?.code ?? "");
    return false;
  }
};

// 예: "1.1.0 (6)". Expo Go 등에서 값이 없으면 null
export const getAppVersion = () => {
  const name = Application.nativeApplicationVersion;
  const build = Application.nativeBuildVersion;
  if (!name) return null;
  const label = build ? `${name} (${build})` : name;
  return label.slice(0, APP_VERSION_MAX_LENGTH);
};

// 예: "SM-N960N" / "iPhone 15". 모르면 OS 이름만
export const getDeviceModel = () => {
  const model = Device.modelName || Device.modelId || Platform.OS;
  const os = Device.osVersion ? ` (${Platform.OS} ${Device.osVersion})` : "";
  return `${model}${os}`.slice(0, DEVICE_MODEL_MAX_LENGTH);
};

// 응답 없이 오래 걸리면 실패로 본다 (이 요청만. apiClient 전역 기본값은 그대로)
export const FEEDBACK_TIMEOUT_MS = 15000;

export const FEEDBACK_RESULT = {
  OK: "ok",
  RATE_LIMITED: "rate_limited",
  FAILED: "failed",
};

// 의견을 보낸다. 결과는 FEEDBACK_RESULT 중 하나 (에러를 던지지 않음).
// 입력 내용은 로그에 남기지 않는다 (손님 개인정보가 섞여 있을 수 있음)
export const sendFeedback = async (content) => {
  try {
    await apiClient.post(
      "/feedback",
      {
        content: content.trim(),
        app_version: getAppVersion(),
        device_model: getDeviceModel(),
      },
      { timeout: FEEDBACK_TIMEOUT_MS }
    );
    return FEEDBACK_RESULT.OK;
  } catch (e) {
    const status = e?.response?.status;
    console.log("의견 전송 실패:", status ?? e?.code ?? "");
    return status === 429 ? FEEDBACK_RESULT.RATE_LIMITED : FEEDBACK_RESULT.FAILED;
  }
};

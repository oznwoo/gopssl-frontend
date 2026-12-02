import { Linking } from "react-native";
import * as Application from "expo-application";
import { getAppConfig } from "./feedbackActions";

const MARKET_URL = "market://details?id=com.oznwoo.gopssl";
// 서버가 주소를 주지 않았을 때 쓴다
const STORE_WEB_URL =
  "https://play.google.com/store/apps/details?id=com.oznwoo.gopssl";

// 내 앱 버전(versionName). Constants는 Expo Go의 값이 나올 수 있어 쓰지 않는다
export const getCurrentVersion = () => Application.nativeApplicationVersion;

// 서버가 알려 주는 Android 버전 정보 (gopssl-backend #33).
// 실패(네트워크·타임아웃·4xx·5xx)하면 null → 안내를 띄우지 않는다
export const fetchUpdateConfig = async () => {
  try {
    const { data } = await getAppConfig();
    return {
      latest: data?.android_latest_version ?? null,
      min: data?.android_min_version ?? null,
      storeUrl: data?.android_store_url ?? null,
    };
  } catch (e) {
    console.log("앱 버전 정보 조회 실패:", e?.response?.status ?? e?.code ?? "");
    return null;
  }
};

// 플레이스토어 앱을 먼저 열고, 실패하면 웹 주소를 연다
export const openStore = async (storeUrl) => {
  try {
    await Linking.openURL(MARKET_URL);
  } catch (e) {
    await Linking.openURL(storeUrl || STORE_WEB_URL).catch((err) =>
      console.log("스토어 열기 실패:", err?.message)
    );
  }
};

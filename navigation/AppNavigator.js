import React, { useEffect, useState } from "react";
import { View, ActivityIndicator } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import MainNavigator from "./MainNavigator";
import AuthNavigator from "./AuthNavigator";
import OnboardingNavigator from "./OnboardingNavigator";
import { useSelector, useDispatch } from "react-redux";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getToken } from "../utils/tokenStorage";
import { resolveStartupToken } from "../constants/baseURL";
import { describeError } from "../utils/describeError";
import { signInSuccess, signUpSuccess } from "../store/authSlice";
import { getAllCustomer, loadCustomersFromStorage } from "../actions/customerActions";
import { fetchTreatmentsThunk } from "../actions/treatmentActions";
import { fetchDailyReport } from "../actions/reportActions";
import colors from "../styles/color";
import DailyReportModal from "../components/DailyReportModal";
import AppUpdateModal from "../components/AppUpdateModal";
import { useAppUpdate } from "../components/useAppUpdate";
import { UPDATE_KIND } from "../utils/appUpdate";
import { HomeTourProvider } from "../components/HomeTour";
import { FeedbackProvider } from "../components/FeedbackProvider";

const AppNavigator = () => {
  const dispatch = useDispatch();
  const isAuth = useSelector((state) => state.auth.isAuthenticated);
  const isFirst = useSelector((state) => state.auth.isFirst);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [reportData, setReportData] = useState(null);
  // 홈 기능 안내가 요청됐거나 떠 있는 동안에는 어제 리포트를 미뤘다가 안내가 끝나면 보여 준다
  const isTourBusy = useSelector(
    (state) => state.tour.requested || state.tour.active
  );

  const userId = useSelector((state) => state.auth.user?.id);
  const appUpdate = useAppUpdate(isAuth && !isBootstrapping ? userId : null);
  const isForceUpdate = appUpdate.kind === UPDATE_KIND.FORCE;

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const [storedToken, userJson, viewedOnboarding] = await Promise.all([
          getToken(),
          AsyncStorage.getItem("user"),
          AsyncStorage.getItem("@viewedOnboarding"),
        ]);

        if (storedToken && userJson) {
          const user = JSON.parse(userJson);
          // 저장된 액세스 토큰이 만료됐으면 화면을 열기 전에 리프레시 토큰으로 먼저 갱신한다.
          // 서버가 거절했거나 리프레시 토큰이 없으면(이전 버전 로그인) 기기가 정리되고 로그인 화면으로 간다
          const token = await resolveStartupToken(storedToken);
          if (!token) return;

          if (viewedOnboarding || user?.store_name) {
            if (!viewedOnboarding && user?.store_name) {
              await AsyncStorage.setItem("@viewedOnboarding", "true");
            }
            dispatch(signInSuccess({ token, user }));
            await dispatch(loadCustomersFromStorage());
            dispatch(getAllCustomer());
            dispatch(fetchTreatmentsThunk());
          } else {
            // store_name도 없는 온보딩 미완료 신규 유저
            dispatch(signUpSuccess({ token, user }));
          }
        }
      } catch (e) {
        console.error("앱 초기화 실패:", describeError(e));
      } finally {
        setIsBootstrapping(false);
      }
    };

    bootstrap();
  }, []);

  useEffect(() => {
    if (isBootstrapping) return;
    if (!isAuth) return;

    const loadReport = async () => {
      try {
        const report = await dispatch(fetchDailyReport());
        if (report) setReportData(report);
      } catch (e) {}
    };

    loadReport();
  }, [isAuth, isBootstrapping]);

  if (isBootstrapping) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={colors.purple} />
      </View>
    );
  }

  return (
    <>
      <NavigationContainer>
        {isAuth ? (
          <HomeTourProvider blocked={isForceUpdate}>
            <FeedbackProvider appUpdate={appUpdate}>
              <MainNavigator />
            </FeedbackProvider>
          </HomeTourProvider>
        ) : isFirst ? (
          <OnboardingNavigator />
        ) : (
          <AuthNavigator />
        )}
      </NavigationContainer>

      <DailyReportModal
        reportData={isTourBusy || isForceUpdate ? null : reportData}
        onClose={() => setReportData(null)}
      />

      <AppUpdateModal visible={isForceUpdate} onUpdate={appUpdate.update} />
    </>
  );
};

export default AppNavigator;

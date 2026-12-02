import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { kstDateString, msUntilNextKstMidnight } from "../utils/kstDate";
import { resolveUpdateKind } from "../utils/appUpdate";
import { appUpdateHiddenDateKey } from "../constants/storageKeys";
import {
  fetchUpdateConfig,
  getCurrentVersion,
  openStore,
} from "../actions/appUpdateActions";

const isSupported = Platform.OS === "android";

// 앱 업데이트 안내 상태 (#58). Android에서 로그인한 동안에만 확인한다 (/app-config가 인증 필요).
// userId: 로그인한 계정 id. 로그인 전이면 null
// 강제 안내는 AppUpdateModal, 선택 안내는 홈 상단 배너(FeedbackProvider)가 그린다
export const useAppUpdate = (userId) => {
  const [config, setConfig] = useState(null);
  // 첫 응답(실패 포함)을 받았는지
  const [checked, setChecked] = useState(false);
  // undefined: 기기 저장소를 아직 안 읽음
  const [hiddenDate, setHiddenDate] = useState(undefined);
  const [today, setToday] = useState(() => kstDateString());

  // 로그인 후 시작할 때 + 앱이 다시 앞으로 올 때 확인한다
  useEffect(() => {
    if (!isSupported || !userId) return undefined;
    let cancelled = false;
    let latestRequest = 0;
    const load = () => {
      const request = ++latestRequest;
      setToday(kstDateString());
      fetchUpdateConfig().then((value) => {
        // 늦게 온 이전 응답이 새 응답을 덮지 않게 한다
        if (cancelled || request !== latestRequest) return;
        setConfig(value);
        setChecked(true);
      });
    };
    load();
    AsyncStorage.getItem(appUpdateHiddenDateKey(userId))
      .catch(() => null) // 읽기 실패 시에는 띄우는 쪽으로
      .then((value) => {
        if (!cancelled) setHiddenDate(value);
      });
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") load();
    });
    return () => {
      cancelled = true;
      sub.remove();
      // 로그아웃·계정 전환: 지난 계정의 상태를 남기지 않는다
      setConfig(null);
      setChecked(false);
      setHiddenDate(undefined);
    };
  }, [userId]);

  // 앱을 켜 둔 채 KST 자정을 넘기면 다음 날 배너가 다시 뜨게 한다 (의견 배너와 같은 방식)
  useEffect(() => {
    const timer = setTimeout(
      () => setToday(kstDateString()),
      msUntilNextKstMidnight() + 1000
    );
    return () => clearTimeout(timer);
  }, [today]);

  // 배너 X: 오늘(KST)만 숨긴다. 저장이 실패해도 지금 화면에서는 숨긴다
  const dismiss = useCallback(() => {
    const date = kstDateString();
    setToday(date);
    setHiddenDate(date);
    if (!userId) return;
    AsyncStorage.setItem(appUpdateHiddenDateKey(userId), date).catch((e) =>
      console.error("업데이트 배너 숨김 저장 실패:", e?.message)
    );
  }, [userId]);

  // 숨김 날짜를 바꾸지 않는다: 업데이트하지 않고 돌아오면 배너가 그대로 남는다
  const storeUrl = config?.storeUrl;
  const update = useCallback(() => openStore(storeUrl), [storeUrl]);

  const kind = config
    ? resolveUpdateKind({ current: getCurrentVersion(), ...config })
    : null;
  const ready = !isSupported || (checked && hiddenDate !== undefined);

  return useMemo(
    () => ({ kind, ready, hiddenDate, today, update, dismiss }),
    [kind, ready, hiddenDate, today, update, dismiss]
  );
};

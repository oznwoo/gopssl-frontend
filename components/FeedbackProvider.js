import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Animated, AppState, StyleSheet, Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSelector } from "react-redux";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import colors from "../styles/color";
import { normalizeFont } from "../utils/responsive";
import { kstDateString, msUntilNextKstMidnight } from "../utils/kstDate";
import { getSessionEpoch, isCurrentSession } from "../utils/session";
import {
  canSubmitFeedback,
  runFeedbackSubmission,
  shouldShowFeedbackBanner,
} from "../utils/feedback";
import { resolveHomeBanner } from "../utils/appUpdate";
import {
  feedbackConsentKey,
  feedbackHiddenDateKey,
} from "../constants/storageKeys";
import {
  fetchFeedbackBannerEnabled,
  sendFeedback,
} from "../actions/feedbackActions";
import FeedbackSheet from "./FeedbackSheet";

// 비공개 테스트용 의견 보내기 (#51).
// 홈 상단 배너와 설정 → '의견 보내기'가 같은 입력 시트를 쓰도록 한곳에서 관리한다.
// 로그인한 화면(MainNavigator)만 감싸므로 로그아웃하면 상태가 모두 사라진다.

const TOAST_MS = 2000;

// appUpdate를 넘기지 않으면 업데이트 안내 없이 의견 배너만 동작한다
const NO_UPDATE = { kind: null, ready: true };

const FeedbackContext = createContext(null);

// appUpdate: useAppUpdate의 결과. 홈 상단 배너 자리가 하나라 업데이트 배너도 여기서 같이 정한다 (#58)
export const FeedbackProvider = ({ children, appUpdate = NO_UPDATE }) => {
  const insets = useSafeAreaInsets();
  const userId = useSelector((state) => state.auth.user?.id);
  const email = useSelector((state) => state.auth.user?.email);
  const tourPending = useSelector(
    (state) => state.tour.requested || state.tour.active
  );

  // null: 아직 모름 (배너 안 띄움)
  const [enabled, setEnabled] = useState(null);
  // undefined: 기기 저장소를 아직 안 읽음 (배너 안 띄움, 읽은 뒤 깜빡이지 않게)
  const [hiddenDate, setHiddenDate] = useState(undefined);
  const [today, setToday] = useState(() => kstDateString());
  // 의견 수집·이용 동의 (계정별로 기기에 기억). 읽기 전·실패 시에는 동의 안 함
  const [consented, setConsented] = useState(false);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  // 서버로 간 요청이 아직 끝나지 않음 (시트를 닫아도 유지). 같은 의견이 두 번 가지 않게 보내기를 잠근다.
  // 연타처럼 렌더 전에 다시 눌리는 경우도 막도록 ref로 같이 들고 있다
  const [isPending, setIsPending] = useState(false);
  const pendingRef = useRef(false);
  const [sendError, setSendError] = useState(null);

  const [toast, setToast] = useState(null);
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef(null);

  // 서버 설정: 처음 + 앱이 다시 앞으로 올 때 (서버에서 껐다 켜는 것이 앱 재시작 없이 반영되게).
  // 날짜도 그때 다시 계산한다 (자정을 넘겨 앱을 다시 열면 배너가 다시 뜨게)
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      setToday(kstDateString());
      fetchFeedbackBannerEnabled().then((value) => {
        if (!cancelled) setEnabled(value);
      });
    };
    load();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") load();
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);

  // 앱을 켜 둔 채 KST 자정을 넘기면 날짜를 바꿔 다음 날 배너가 다시 뜨게 한다
  useEffect(() => {
    const timer = setTimeout(
      () => setToday(kstDateString()),
      msUntilNextKstMidnight() + 1000
    );
    return () => clearTimeout(timer);
  }, [today]);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    AsyncStorage.getItem(feedbackHiddenDateKey(userId))
      .catch(() => null) // 읽기 실패 시에는 띄우는 쪽으로
      .then((value) => {
        if (!cancelled) setHiddenDate(value);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    AsyncStorage.getItem(feedbackConsentKey(userId))
      .catch(() => null)
      .then((value) => {
        if (!cancelled) setConsented(value === "true");
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // 체크하면 기억하고, 해제하면 지운다. 저장이 실패해도 지금 화면에서는 바뀐 값을 쓴다
  const toggleConsent = useCallback(() => {
    const next = !consented;
    setConsented(next);
    if (!userId) return;
    const key = feedbackConsentKey(userId);
    (next
      ? AsyncStorage.setItem(key, "true")
      : AsyncStorage.removeItem(key)
    ).catch((e) => console.error("의견 수집 동의 저장 실패:", e?.message));
  }, [consented, userId]);

  // 오늘(KST)만 숨긴다. 저장이 실패해도 지금 화면에서는 숨긴다
  const hideForToday = useCallback(() => {
    const date = kstDateString();
    setToday(date);
    setHiddenDate(date);
    if (!userId) return;
    AsyncStorage.setItem(feedbackHiddenDateKey(userId), date).catch((e) =>
      console.error("피드백 배너 숨김 저장 실패:", e?.message)
    );
  }, [userId]);

  const showToast = useCallback(
    (message) => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      setToast(message);
      toastOpacity.setValue(0);
      Animated.timing(toastOpacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }).start();
      toastTimer.current = setTimeout(() => {
        Animated.timing(toastOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }).start(() => setToast(null));
      }, TOAST_MS);
    },
    [toastOpacity]
  );

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    []
  );

  const openSheet = useCallback(() => {
    setSendError(null);
    setSheetVisible(true);
  }, []);

  // 보내는 중인 요청 번호. 시트를 닫으면 번호를 올려 그 요청을 시트에서 떼어 낸다
  // (응답을 기다리지 않고 바로 닫힘. 늦은 응답 처리는 runFeedbackSubmission 참고)
  const requestSeq = useRef(0);

  // 보내는 중에도 닫을 수 있다 (응답이 오지 않아도 앱을 계속 쓸 수 있게).
  // 쓰던 내용은 남겨 두고 다시 열면 그대로 보인다. 보내기에 성공하면 비운다
  const closeSheet = useCallback(() => {
    requestSeq.current += 1;
    setIsSending(false);
    setSheetVisible(false);
  }, []);

  const submit = useCallback(async () => {
    if (
      pendingRef.current ||
      !canSubmitFeedback({ draft, isSending, isPending, consented })
    ) {
      return;
    }
    const id = ++requestSeq.current;
    const epoch = getSessionEpoch();
    await runFeedbackSubmission({
      content: draft,
      send: sendFeedback,
      isAttached: () => requestSeq.current === id,
      isSameSession: () => isCurrentSession(epoch),
      ui: {
        setPending: (v) => {
          pendingRef.current = v;
          setIsPending(v);
        },
        setSending: setIsSending,
        setError: setSendError,
        closeSheet: () => setSheetVisible(false),
        clearDraftIf: (sent) => setDraft((d) => (d === sent ? "" : d)),
        hideBannerToday: hideForToday,
        showToast,
      },
    });
  }, [isSending, isPending, consented, draft, hideForToday, showToast]);

  const feedbackVisible =
    hiddenDate !== undefined &&
    shouldShowFeedbackBanner({ enabled, tourPending, hiddenDate, today });

  // 홈 상단에 띄울 배너 (HOME_BANNER 값 또는 null)
  const banner = resolveHomeBanner({
    updateReady: appUpdate.ready,
    updateKind: appUpdate.kind,
    updateHiddenDate: appUpdate.hiddenDate,
    today: appUpdate.today,
    tourPending,
    feedbackVisible,
  });

  const { update: openUpdate, dismiss: dismissUpdate } = appUpdate;
  const value = useMemo(
    () => ({
      banner,
      dismissFeedback: hideForToday,
      openSheet,
      dismissUpdate,
      openUpdate,
    }),
    [banner, hideForToday, openSheet, dismissUpdate, openUpdate]
  );

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <FeedbackSheet
        visible={sheetVisible}
        email={email}
        value={draft}
        onChangeText={setDraft}
        isSending={isSending}
        isPending={isPending}
        consented={consented}
        onToggleConsent={toggleConsent}
        error={sendError}
        onSubmit={submit}
        onClose={closeSheet}
      />
      {toast && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            { bottom: insets.bottom + 88, opacity: toastOpacity },
          ]}
        >
          <Text style={styles.toastText}>{toast}</Text>
        </Animated.View>
      )}
    </FeedbackContext.Provider>
  );
};

// Provider 밖에서는 배너를 숨기고 시트도 열지 않는다
const FALLBACK = {
  banner: null,
  dismissFeedback: () => {},
  openSheet: () => {},
  dismissUpdate: () => {},
  openUpdate: () => {},
};

export const useFeedback = () => useContext(FeedbackContext) ?? FALLBACK;

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    alignSelf: "center",
    backgroundColor: "rgba(46, 43, 28, 0.9)",
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  toastText: {
    fontFamily: "nanumSquareB",
    fontSize: normalizeFont(15),
    letterSpacing: -0.5,
    color: "#fff",
  },
});

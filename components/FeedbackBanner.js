import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import colors from "../styles/color";
import { commonStyles } from "../styles/commonStyles";
import { normalizeFont } from "../utils/responsive";
import { HOME_BANNER } from "../utils/appUpdate";
import { useFeedback } from "./FeedbackProvider";

// 홈 상단 배너 카드. 자리는 하나이고 업데이트 안내(#58) 또는 의견 보내기(#51)를 보여 준다. 표시 조건은 FeedbackProvider가 정한다.
// 화면을 가리지 않도록 일반 레이아웃으로 넣고, 오른쪽 위 X를 누르면 오늘만 숨긴다.
// 나타날 때는 작았다가 커지며 서서히 보이고, 사라질 때는 작아지며 흐려진 뒤 빠진다.
const APPEAR_MS = 250;
const DISAPPEAR_MS = 200;
const START_SCALE = 0.9;

const CONTENT = {
  [HOME_BANNER.UPDATE]: {
    title: "새 버전이 나왔어요",
    subtitle: "업데이트하고 새로워진 앱을 써 보세요",
    button: "업데이트",
  },
  [HOME_BANNER.FEEDBACK]: {
    title: "베타 테스트 중이에요",
    subtitle: "불편한 점이나 원하는 기능을 알려주세요",
    button: "의견 남기기",
  },
};

// 숨김 조건이 되어도 사라지는 애니메이션이 끝날 때까지는 카드를 그려 둔다
const FeedbackBanner = () => {
  const { banner, dismissFeedback, openSheet, dismissUpdate, openUpdate } =
    useFeedback();
  const bannerVisible = banner !== null;
  // 업데이트 → 의견으로 바뀔 때는 같은 카드에서 내용만 바꾼다 (레이아웃이 움직이지 않게).
  // 사라지는 동안에는 마지막 내용을 그대로 보여 준다
  const lastBanner = useRef(banner);
  if (banner) lastBanner.current = banner;
  const [rendered, setRendered] = useState(bannerVisible);
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (bannerVisible) {
      setRendered(true);
      Animated.timing(appear, {
        toValue: 1,
        duration: APPEAR_MS,
        useNativeDriver: true,
      }).start();
      return undefined;
    }
    let cancelled = false;
    Animated.timing(appear, {
      toValue: 0,
      duration: DISAPPEAR_MS,
      useNativeDriver: true,
    }).start(({ finished }) => {
      // 사라지는 도중 다시 보이게 됐으면(중단됨) 내리지 않는다
      if (finished && !cancelled) setRendered(false);
    });
    return () => {
      cancelled = true;
    };
  }, [bannerVisible, appear]);

  if (!rendered || !lastBanner.current) return null;

  const isUpdate = lastBanner.current === HOME_BANNER.UPDATE;
  const content = CONTENT[lastBanner.current];

  return (
    <Animated.View
      // 사라지는 중에는 눌리지 않게
      pointerEvents={bannerVisible ? "auto" : "none"}
      style={[
        styles.card,
        {
          opacity: appear,
          transform: [
            {
              scale: appear.interpolate({
                inputRange: [0, 1],
                outputRange: [START_SCALE, 1],
              }),
            },
          ],
        },
      ]}
    >
      <View style={styles.textBox}>
        <Text style={styles.title}>{content.title}</Text>
        <Text style={styles.subtitle}>{content.subtitle}</Text>
      </View>
      <TouchableOpacity
        style={styles.button}
        onPress={isUpdate ? openUpdate : openSheet}
      >
        <Text style={styles.buttonText}>{content.button}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.close}
        onPress={isUpdate ? dismissUpdate : dismissFeedback}
        hitSlop={10}
        accessibilityLabel="오늘 하루 닫기"
      >
        <Ionicons name="close" size={12} color="#fff" />
      </TouchableOpacity>
    </Animated.View>
  );
};

export default FeedbackBanner;

const CLOSE_SIZE = 20;

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 4,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: "#fff",
    ...commonStyles.lightDropShadow,
  },
  textBox: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontFamily: "nanumSquareEB",
    fontSize: normalizeFont(16),
    letterSpacing: -0.5,
    color: colors.purple,
  },
  subtitle: {
    fontFamily: "nanumSquareR",
    fontSize: normalizeFont(13),
    letterSpacing: -0.5,
    color: "#2E2B1C",
  },
  button: {
    backgroundColor: colors.purple,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  buttonText: {
    fontFamily: "nanumSquareB",
    fontSize: normalizeFont(13),
    letterSpacing: -0.5,
    color: "#fff",
  },
  // 카드 오른쪽 위 모서리에 반쯤 걸친 원형 X
  close: {
    position: "absolute",
    top: -CLOSE_SIZE / 2 + 2,
    right: -CLOSE_SIZE / 2 + 2,
    width: CLOSE_SIZE,
    height: CLOSE_SIZE,
    borderRadius: CLOSE_SIZE / 2,
    backgroundColor: colors.lightPurple,
    justifyContent: "center",
    alignItems: "center",
  },
});

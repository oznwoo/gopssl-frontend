import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import colors from "../styles/color";
import { commonStyles } from "../styles/commonStyles";
import { normalizeFont } from "../utils/responsive";
import { useFeedback } from "./FeedbackProvider";

// 홈 상단 "베타 테스트 중이에요" 카드 (#51). 표시 조건은 FeedbackProvider가 정한다.
// 화면을 가리지 않도록 일반 레이아웃으로 넣고, X를 누르면 오늘만 숨긴다.
const FeedbackBanner = () => {
  const { bannerVisible, dismissBanner, openSheet } = useFeedback();
  if (!bannerVisible) return null;

  return (
    <View style={styles.card}>
      <View style={styles.textBox}>
        <Text style={styles.title}>베타 테스트 중이에요</Text>
        <Text style={styles.subtitle}>
          불편한 점이나 원하는 기능을 알려주세요
        </Text>
        <TouchableOpacity style={styles.button} onPress={openSheet}>
          <Text style={styles.buttonText}>의견 남기기</Text>
        </TouchableOpacity>
      </View>
      <TouchableOpacity
        style={styles.close}
        onPress={dismissBanner}
        hitSlop={12}
        accessibilityLabel="오늘 하루 닫기"
      >
        <Ionicons name="close" size={20} color={colors.lightPurple} />
      </TouchableOpacity>
    </View>
  );
};

export default FeedbackBanner;

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginHorizontal: 20,
    marginTop: 8,
    marginBottom: 4,
    paddingVertical: 14,
    paddingLeft: 16,
    paddingRight: 8,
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
    alignSelf: "flex-start",
    marginTop: 8,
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
  close: {
    padding: 4,
  },
});

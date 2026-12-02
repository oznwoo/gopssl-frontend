import React from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import colors from "../styles/color";
import { normalizeFont } from "../utils/responsive";

// 강제 업데이트 안내 (#58). 닫을 수 없다: 닫기 버튼이 없고 뒤로 가기도 무시한다.
// 선택 업데이트는 홈 상단 배너(FeedbackBanner)가 안내한다
const AppUpdateModal = ({ visible, onUpdate }) => {
  const insets = useSafeAreaInsets();
  if (!visible) return null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {}}
    >
      <View
        style={[
          styles.overlay,
          // 하단 3버튼 내비게이션에 버튼이 가려지지 않게
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View style={styles.card}>
          <Text style={styles.title}>업데이트가 필요해요</Text>
          <Text style={styles.text}>
            지금 버전은 더 이상 사용할 수 없어요.{"\n"}업데이트한 뒤 이용해
            주세요.
          </Text>
          <TouchableOpacity style={styles.button} onPress={onUpdate}>
            <Text style={styles.buttonText}>업데이트</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

export default AppUpdateModal;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    gap: 16,
  },
  title: {
    fontFamily: "nanumSquareEB",
    fontSize: normalizeFont(20),
    letterSpacing: -0.5,
    color: colors.purple,
  },
  text: {
    fontFamily: "nanumSquareR",
    fontSize: normalizeFont(16),
    lineHeight: normalizeFont(24),
    letterSpacing: -0.5,
    color: "#2E2B1C",
  },
  button: {
    backgroundColor: colors.purple,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  buttonText: {
    fontFamily: "nanumSquareEB",
    fontSize: normalizeFont(16),
    letterSpacing: -0.5,
    color: "#fff",
  },
});

import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import colors from "../styles/color";
import { normalizeFont } from "../utils/responsive";
import { FEEDBACK_MAX_LENGTH } from "../actions/feedbackActions";
import { canSubmitFeedback } from "../utils/feedback";

// 의견 입력 시트 (#51). 아래에서 올라오는 카드.
// Modal을 쓰지 않고 앱 화면 위에 겹쳐 그린다: Android edge-to-edge에서 Modal(별도 창)은
// 키보드가 올라와도 창 크기가 줄지 않아 아래 버튼이 가려지기 쉽다.
// 같은 창 안의 KeyboardAvoidingView(padding)가 키보드 위치만큼 시트를 밀어 올리고,
// 안내 문구·입력 칸은 ScrollView로 줄어들게 해서 보내기 버튼은 항상 키보드 위에 남긴다.
// 키보드가 없을 때는 하단 3버튼 내비게이션·홈 인디케이터만큼(insets.bottom) 띄운다.
// 보내는 중에도 X·뒤로 가기·바깥 탭으로 닫을 수 있다 (응답이 늦어도 앱을 계속 쓰게).

const useKeyboardVisible = () => {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, () => setVisible(true));
    const hide = Keyboard.addListener(hideEvent, () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
};

const FeedbackSheet = ({
  visible,
  email,
  value,
  onChangeText,
  isSending,
  isPending,
  consented,
  onToggleConsent,
  error,
  onSubmit,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();

  // Android 뒤로 가기: 시트만 닫는다
  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!visible) return null;

  const canSend = canSubmitFeedback({
    draft: value,
    isSending,
    isPending,
    consented,
  });

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel="닫기"
      />
      <KeyboardAvoidingView
        behavior="padding"
        style={styles.avoider}
        pointerEvents="box-none"
      >
        <View
          style={[
            styles.sheet,
            { marginTop: insets.top + 12 },
            {
              paddingBottom: keyboardVisible ? 12 : insets.bottom + 12,
            },
          ]}
        >
          <View style={styles.header}>
            <Text style={styles.title}>의견 보내기</Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={12}
              accessibilityLabel="닫기"
            >
              <Ionicons name="close" size={22} color={colors.lightPurple} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.guide}>
              지금은 베타 테스트 기간이라 부족한 부분이 많아요.{"\n"}
              불편했던 점이나 있었으면 하는 기능을 편하게 말씀해 주세요.
              {"\n\n"}
              보내주신 내용은 개발자 메일로 바로 전달되고, 개발자가 읽은 뒤
              가입하신 이메일({email || "가입 이메일"})로 잘 받았다는 답장을
              드릴 예정이에요.
            </Text>

            <TextInput
              style={styles.input}
              value={value}
              onChangeText={onChangeText}
              placeholder="여기에 적어 주세요"
              placeholderTextColor={colors.lightPurple}
              multiline
              textAlignVertical="top"
              maxLength={FEEDBACK_MAX_LENGTH}
              editable={!isSending}
            />
            <View style={styles.inputFooter}>
              <Text style={styles.notice}>
                ※ 손님 이름·연락처 같은 개인정보는 적지 말아 주세요.
              </Text>
              <Text style={styles.counter}>
                {value.length}/{FEEDBACK_MAX_LENGTH}
              </Text>
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}

            {/* 동의 문구는 스크롤 영역 맨 끝(체크 줄 바로 위)에 둔다.
                체크 줄은 아래에 고정해서 키보드가 올라와도 보내기 버튼과 같이 보이게 한다 */}
            <View style={styles.consentBox}>
              <Text style={styles.consentTitle}>
                [선택] 개인정보 수집·이용 동의
              </Text>
              <Text style={styles.consentText}>
                · 수집 항목: 의견 내용, 가입 이메일({email || "가입 이메일"}),
                가게 이름, 앱 버전, 기기 모델, 보낸 시각{"\n"}
                · 목적: 의견 확인 및 답변 메일 발송{"\n"}
                · 보관 기간: 답변 후 1년 또는 회원 탈퇴 시까지{"\n"}
                · 답변 메일 처리를 위해 Google(Gmail, 미국 등)로 전송됩니다
              </Text>
              <Text style={styles.consentText}>
                동의하지 않아도 앱 사용에는 제한이 없으며, 이 경우 의견을 보낼
                수 없습니다.
              </Text>
            </View>
          </ScrollView>

          <TouchableOpacity
            style={styles.consentRow}
            onPress={onToggleConsent}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consented }}
            accessibilityLabel="개인정보 수집·이용에 동의합니다"
            hitSlop={{ top: 6, bottom: 6 }}
          >
            <View style={[styles.checkbox, consented && styles.checkboxOn]}>
              {consented && <Text style={styles.checkMark}>✓</Text>}
            </View>
            <Text style={styles.consentLabel}>위 내용에 동의합니다</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}
            onPress={onSubmit}
            disabled={!canSend}
          >
            {isSending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.sendText}>
                {isPending ? "보내는 중" : "보내기"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

export default FeedbackSheet;

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  avoider: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    flexShrink: 1,
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
    paddingHorizontal: 20,
    gap: 12,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    fontFamily: "nanumSquareEB",
    fontSize: normalizeFont(18),
    letterSpacing: -0.5,
    color: colors.purple,
  },
  body: {
    flexShrink: 1,
  },
  bodyContent: {
    gap: 10,
  },
  guide: {
    fontFamily: "nanumSquareR",
    fontSize: normalizeFont(14),
    lineHeight: normalizeFont(21),
    letterSpacing: -0.5,
    color: "#2E2B1C",
  },
  input: {
    minHeight: 110,
    maxHeight: 180,
    borderWidth: 1,
    borderColor: colors.secondPurple,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    fontFamily: "nanumSquareR",
    fontSize: normalizeFont(15),
    color: "#2E2B1C",
  },
  inputFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  notice: {
    flex: 1,
    fontFamily: "nanumSquareR",
    fontSize: normalizeFont(12),
    letterSpacing: -0.3,
    color: "#8E8E93",
  },
  counter: {
    fontFamily: "nanumSquareR",
    fontSize: normalizeFont(12),
    color: "#8E8E93",
  },
  error: {
    fontFamily: "nanumSquareB",
    fontSize: normalizeFont(13),
    letterSpacing: -0.3,
    color: colors.alert,
  },
  consentBox: {
    gap: 4,
    paddingTop: 4,
  },
  consentTitle: {
    fontFamily: "nanumSquareB",
    fontSize: normalizeFont(12),
    letterSpacing: -0.3,
    color: "#5C5C60",
  },
  consentText: {
    fontFamily: "nanumSquareR",
    fontSize: normalizeFont(11),
    lineHeight: normalizeFont(17),
    letterSpacing: -0.3,
    color: "#8E8E93",
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderWidth: 1,
    borderColor: "#2E2B1C",
    borderRadius: 4,
    justifyContent: "center",
    alignItems: "center",
  },
  checkboxOn: {
    backgroundColor: colors.purple,
    borderColor: colors.purple,
  },
  checkMark: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "bold",
  },
  consentLabel: {
    fontFamily: "nanumSquareB",
    fontSize: normalizeFont(13),
    letterSpacing: -0.3,
    color: "#2E2B1C",
  },
  sendButton: {
    backgroundColor: colors.purple,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
  },
  sendButtonDisabled: {
    opacity: 0.4,
  },
  sendText: {
    fontFamily: "nanumSquareEB",
    fontSize: normalizeFont(16),
    color: "#fff",
  },
});

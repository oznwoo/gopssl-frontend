import React from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import BaseInput from "./BaseInput";
import colors from "../../styles/color";
import { normalizeFont } from "../../utils/responsive";

// 처리방침: 메모 칸에 민감정보를 입력하지 않도록 안내한다.
// placeholder는 이미 메모가 있는 수정 화면에서 보이지 않으므로 칸 아래에 항상 표시한다.
export const SENSITIVE_INFO_HINT =
  "질환·임신·복용 약 등 민감한 정보는 적지 마세요";

const DetailInput = ({
  value,
  onChangeText,
  onFocus,
  inputProps = {},
  ...rest
}) => {
  // 읽기 전용(삭제된 손님 등)일 때는 입력할 일이 없으므로 안내를 숨긴다
  const showHint = rest.editable !== false;

  return (
    <BaseInput {...rest} portraitMode={true} onFocus={onFocus}>
      <TextInput
        placeholder="고객님을 기억하기 위한 어떠한 것이든 입력해주세요."
        style={styles.detail}
        multiline
        numberOfLines={4}
        textAlignVertical="top"
        value={value}
        onChangeText={onChangeText}
        onFocus={(e) => {
          onFocus && onFocus(e);
          // 기존에 inputProps나 rest에 있던 onFocus도 호출
          inputProps.onFocus && inputProps.onFocus(e);
          rest.onFocus && rest.onFocus(e);
        }}
        {...inputProps}
      />
      {showHint && (
        <View style={styles.hintRow}>
          <Ionicons
            name="information-circle-outline"
            size={normalizeFont(13)}
            color={colors.alert}
          />
          <Text style={styles.hintText}>{SENSITIVE_INFO_HINT}</Text>
        </View>
      )}
    </BaseInput>
  );
};

export default DetailInput;

const styles = StyleSheet.create({
  detail: {
    width: "100%",
    borderWidth: 1,
    borderColor: colors.purple,
    borderRadius: 8,
    padding: 16,
    fontSize: normalizeFont(12),
    fontFamily: "nanumSquareR",
    alignSelf: "center",
  },
  hintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: -4,
  },
  hintText: {
    flexShrink: 1,
    fontSize: normalizeFont(12),
    fontFamily: "nanumSquareR",
    color: colors.alert,
    letterSpacing: -0.5,
  },
});

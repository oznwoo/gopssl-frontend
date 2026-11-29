import React from "react";
import { Alert } from "react-native";
import { Formik } from "formik";
import { useDispatch } from "react-redux";

import AccountChangeLayout, { HelperText } from "../components/AccountChangeLayout";
import { PasswordInput } from "../components/Input";
import { changePassword } from "../actions/userActions";
import { logout } from "../actions/authActions";
import { ChangePasswordSchema } from "../schemas/AccountSchema";
import { PASSWORD_RULE_TEXT } from "../schemas/passwordSchema";

// 설정 > 계정 > 비밀번호 변경 (19a)
// 성공하면 서버가 이 기기를 포함한 모든 로그인의 리프레시 토큰을 폐기하므로,
// 안내 후 바로 로그아웃하고 새 비밀번호로 다시 로그인하게 한다 (23b 결정)
const ChangePasswordScreen = () => {
  const dispatch = useDispatch();

  const handleChange = async (values, { setSubmitting, setErrors }) => {
    try {
      await dispatch(
        changePassword({
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        }),
      );
      Alert.alert(
        "알림",
        "비밀번호가 변경되었습니다.\n새 비밀번호로 다시 로그인해주세요.",
        [{ text: "확인", onPress: () => dispatch(logout()) }],
        // 안드로이드 뒤로가기로 닫아도 로그아웃한다
        { cancelable: false },
      );
    } catch (error) {
      setErrors(error.fieldErrors || { submit: error.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Formik
      initialValues={{ currentPassword: "", newPassword: "", newPasswordConfirm: "" }}
      validationSchema={ChangePasswordSchema}
      onSubmit={handleChange}
    >
      {({
        handleChange: onChange,
        handleBlur,
        handleSubmit,
        values,
        errors,
        touched,
        isSubmitting,
        isValid,
        dirty,
      }) => (
        <AccountChangeLayout
          title="비밀번호 변경"
          submitTitle="변경"
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
          disable={!isValid || !dirty}
          submitError={errors.submit}
        >
          <PasswordInput
            id="currentPassword"
            label="현재 비밀번호"
            autoCapitalize="none"
            value={values.currentPassword}
            onChangeText={onChange("currentPassword")}
            onBlur={handleBlur("currentPassword")}
            errorText={touched.currentPassword && errors.currentPassword}
          />
          <PasswordInput
            id="newPassword"
            label="새 비밀번호"
            autoCapitalize="none"
            value={values.newPassword}
            onChangeText={onChange("newPassword")}
            onBlur={handleBlur("newPassword")}
            errorText={touched.newPassword && errors.newPassword}
          />
          {!(touched.newPassword && errors.newPassword) && (
            <HelperText>{PASSWORD_RULE_TEXT}</HelperText>
          )}
          <PasswordInput
            id="newPasswordConfirm"
            label="새 비밀번호 확인"
            autoCapitalize="none"
            value={values.newPasswordConfirm}
            onChangeText={onChange("newPasswordConfirm")}
            onBlur={handleBlur("newPasswordConfirm")}
            // 가입 폼과 같이, 입력을 시작하면 바로 일치 여부를 보여준다
            errorText={
              (touched.newPasswordConfirm || values.newPasswordConfirm !== "") &&
              errors.newPasswordConfirm
            }
          />
        </AccountChangeLayout>
      )}
    </Formik>
  );
};

export default ChangePasswordScreen;

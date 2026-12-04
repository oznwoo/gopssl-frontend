import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    Alert,
    View,
    KeyboardAvoidingView,
    Platform,
    Dimensions,
} from "react-native";
import SubmitButton from "./SubmitButton";
import colors from "../styles/color";
import { Formik } from "formik";
import {
    DetailInput,
    DateInput,
    TreatmentInput,
    TypeInput,
    CustomerSearchInput,
} from "./Input";
import { useDispatch, useSelector } from "react-redux";
import { useNavigation } from "@react-navigation/native";
import { SaleSchema } from "../schemas/SaleSchema";
import {
    deleteSaleById,
    postSaleThunk,
    updateSaleThunk,
} from "../actions/saleActions";
import { commonStyles } from "../styles/commonStyles";
import { getAllCustomer, registerCustomer } from "../actions/customerActions";
import { normalizeFont } from "../utils/responsive";
import { describeError } from "../utils/describeError";
import { CUSTOMER_CHOICE } from "../utils/customerChoice";

// 값이 바뀔 때마다 최신 값 전체로 검증한다.
// Formik의 setFieldValue는 값은 바로 반영하지만 검증은 마지막 렌더의 값으로 한다.
// 시술 선택처럼 한 번에 여러 필드를 바꾸면 마지막 검증이 옛 값으로 돌아, 이미 고른 시술이
// 없다는 에러가 남고 등록·수정 버튼이 계속 흐렸다. 그래서 validateOnChange를 끄고 여기서 검증한다
const ValidateOnValuesChange = ({ values, validateForm }) => {
    useEffect(() => {
        validateForm(values);
    }, [values, validateForm]);
    return null;
};

const SaleForm = ({ saleDate, data, mode }) => {
    const dispatch = useDispatch();
    const navigation = useNavigation();
    const { id } = useSelector((state) => state.auth.user);
    const scrollViewRef = useRef(null);

    // 손님은 만들었는데 매출 등록·수정이 실패했을 때 다시 쓸 손님 { name, id }.
    // name은 서버에 보낸 이름("신규고객" 버튼이면 undefined). 이름이 바뀌면 쓰지 않는다.
    // 매출 등록·수정에 성공하면 비우고, 화면을 나가면 함께 사라진다
    const createdCustomer = useRef(null);

    // 등록에 성공할 때마다 올린다. 시술 입력 칸은 선택을 자기 상태로 들고 있어 resetForm으로 비워지지 않으므로,
    // key로 새로 그려 이어서 등록할 때 화면과 폼 값이 어긋나지 않게 한다
    const [registerCount, setRegisterCount] = useState(0);

    // 각 입력 필드의 Y 위치를 저장할 객체
    const inputPositions = useRef({});

    // 키보드가 올라올 때 해당 필드로 스크롤하는 함수
    const scrollToInput = (inputId) => {
        if (
            scrollViewRef.current &&
            inputPositions.current[inputId] !== undefined
        ) {
            setTimeout(() => {
                const inputY = inputPositions.current[inputId];
                const keyboardHeight = Platform.OS === "ios" ? 280 : 250;

                // 👇 fixedBottomContainer 높이 측정
                const bottomContainerHeight = Platform.OS === "ios" ? 0 : 180;
                const additionalPadding = 100;

                const availableHeight =
                    Dimensions.get("window").height -
                    keyboardHeight -
                    bottomContainerHeight;

                const targetY = inputY - availableHeight / 3;
                const scrollY = Math.max(0, targetY - additionalPadding);

                scrollViewRef.current.scrollTo({ y: scrollY, animated: true });
            }, 150);
        }
    };

    // 입력 필드의 위치를 저장하는 함수
    const handleInputLayout = (inputId, event) => {
        const { y } = event.nativeEvent.layout;
        inputPositions.current[inputId] = y;
    };

    const reshapedTreatments = data?.treatments?.map((item) => {
        const newItem = {
            treatment_id: item.treatment_id,
            price: item.price,
        };

        return newItem;
    });

    const isDeletedCustomer = mode === "view" && data?.is_customer_deleted;
    // 영구 삭제하면 서버가 매출의 customer_id를 비운다. 이때만 원래 이름을 알 수 없다
    const isCustomerGone = mode === "view" && data?.customer_id == null;
    // 잠긴 고객명을 눌렀을 때의 안내. Formik 에러에 넣으면 isValid가 false가 되어 수정 버튼이 흐려진다
    const [showLockedNotice, setShowLockedNotice] = useState(false);
    const lockedNotice = isCustomerGone
        ? "영구 삭제된 고객님은 변경할 수 없습니다."
        : "삭제된 고객님은 변경할 수 없습니다. 설정 > 삭제된 고객에서 복구할 수 있습니다.";

    const initialValues =
        mode === "view" && data
            ? {
                  customerId: data.customer_id ?? null,
                  customerChoice: CUSTOMER_CHOICE.EXISTING, // 원래 손님
                  name: isCustomerGone
                      ? "삭제된 고객님"
                      : data.customer_name || "",
                  saleDate: new Date(data.sale_date) || new Date(),
                  paymentType: data.payment_type || "",
                  detail: data.detail || "",
                  treatmentList: reshapedTreatments || [],
                  extraPrices: data.extra_prices || {},
                  totalAmount: data.total_amount,
              }
            : {
                  customerId: -1,
                  customerChoice: CUSTOMER_CHOICE.NO_RESULTS,
                  name: "",
                  saleDate: saleDate || new Date(),
                  paymentType: "",
                  detail: "",
                  treatmentList: [],
                  extraPrices: {},
                  totalAmount: 0,
              };

    // 목록 갱신이 실패해도 매출 등록·수정 결과에는 영향을 주지 않는다
    const refreshCustomers = async () => {
        try {
            await dispatch(getAllCustomer());
        } catch (e) {
            console.log("손님 목록 갱신 실패:", describeError(e));
        }
    };

    // 새 손님을 만들고 id를 돌려준다. 앞서 만든 같은 이름의 손님이 있으면 다시 쓴다
    const ensureNewCustomer = async (newName) => {
        const created = createdCustomer.current;
        if (created && created.name === newName) return created.id;
        const res = await dispatch(
            registerCustomer({ user_id: id, name: newName }),
        );
        createdCustomer.current = { name: newName, id: res.id };
        return res.id;
    };

    // 등록 핸들러
    const handleRegister = (values, formikHelpers) => {
        const { setSubmitting, resetForm } = formikHelpers;
        const isExisting = values.customerChoice === CUSTOMER_CHOICE.EXISTING;
        // "신규고객" 버튼은 이름을 보내지 않는다 (서버 기본값)
        const newName =
            values.customerChoice === CUSTOMER_CHOICE.NEW
                ? values.name.trim()
                : undefined;

        Alert.alert(
            "등록 확인",
            newName
                ? `새 고객 '${newName}'님을 등록하고 매출을 등록하시겠습니까?`
                : "매출을 등록하시겠습니까?",
            [
                {
                    text: "취소",
                    style: "cancel",
                    onPress: () => setSubmitting(false),
                },
                {
                    text: "등록",
                    style: "default",
                    onPress: async () => {
                        setSubmitting(true);
                        let isCustomerReady = false;
                        try {
                            const customer_id = isExisting
                                ? values.customerId
                                : await ensureNewCustomer(newName);
                            isCustomerReady = true;

                            const sale_date = new Date(values.saleDate)
                                .toISOString()
                                .split("T")[0];

                            const treatments = values.treatmentList.map(
                                ({ treatment_id, price }) => ({
                                    treatment_id,
                                    price,
                                }),
                            );

                            const saleData = {
                                user_id: id,
                                customer_id,
                                sale_date,
                                detail: values.detail,
                                payment_type: values.paymentType,
                                total_amount: values.totalAmount,
                                treatments,
                                extra_prices: values.extraPrices,
                            };

                            await dispatch(postSaleThunk(saleData));
                            createdCustomer.current = null;
                            await refreshCustomers();
                            Alert.alert("알림", "매출 등록이 완료되었습니다.");
                            resetForm();
                            setRegisterCount((count) => count + 1);
                        } catch (error) {
                            console.log(describeError(error));
                            // 손님은 만들어졌으므로 목록에 보이게 한다
                            if (!isExisting && isCustomerReady) {
                                await refreshCustomers();
                            }
                            Alert.alert("알림", "등록 중 오류가 발생했습니다.");
                        } finally {
                            setSubmitting(false);
                        }
                    },
                },
            ],
            {
                cancelable: true,
                // Android: 바깥을 누르거나 뒤로 가기로 닫으면 취소 버튼 대신 이것만 불린다
                onDismiss: () => setSubmitting(false),
            },
        );
    };

    // 수정 핸들러
    const handleUpdate = (values, formikHelpers) => {
        const { setSubmitting, setValues } = formikHelpers;
        const isNew = values.customerChoice === CUSTOMER_CHOICE.NEW;
        const newName = values.name.trim();

        Alert.alert(
            "수정 확인",
            isNew
                ? `새 고객 '${newName}'님을 등록하고 매출을 수정하시겠습니까?`
                : "매출 정보를 수정하시겠습니까?",
            [
                {
                    text: "취소",
                    style: "cancel",
                    onPress: () => {
                        setSubmitting(false);
                    },
                },
                {
                    text: "수정",
                    style: "default",
                    onPress: async () => {
                        setSubmitting(true);
                        let isCustomerReady = false;
                        try {
                            const customer_id = isNew
                                ? await ensureNewCustomer(newName)
                                : values.customerId;
                            isCustomerReady = true;

                            const sale_id = data?.id;
                            const sale_date = new Date(values.saleDate)
                                .toISOString()
                                .split("T")[0];

                            const treatments = values.treatmentList.map(
                                ({ treatment_id, price }) => ({
                                    treatment_id,
                                    price,
                                }),
                            );

                            const saleData = {
                                id: sale_id,
                                user_id: id,
                                customer_id,
                                sale_date,
                                detail: values.detail,
                                payment_type: values.paymentType,
                                total_amount: values.totalAmount,
                                treatments,
                                extra_prices: values.extraPrices,
                            };

                            await dispatch(updateSaleThunk(saleData));
                            createdCustomer.current = null;
                            // 수정 화면은 성공해도 폼이 남으므로, 다시 수정할 때 손님이 또
                            // 생기지 않게 방금 만든 손님을 고른 상태로 바꾼다
                            if (isNew) {
                                setValues(
                                    (prev) =>
                                        prev.customerChoice ===
                                            CUSTOMER_CHOICE.NEW &&
                                        prev.name === values.name
                                            ? {
                                                  ...prev,
                                                  customerId: customer_id,
                                                  customerChoice:
                                                      CUSTOMER_CHOICE.EXISTING,
                                              }
                                            : prev,
                                    false,
                                );
                            }
                            await refreshCustomers();
                            Alert.alert(
                                "알림",
                                "매출 정보 수정이 완료되었습니다.",
                            );
                        } catch (error) {
                            console.log(describeError(error));
                            // 손님은 만들어졌으므로 목록에 보이게 한다
                            if (isNew && isCustomerReady) {
                                await refreshCustomers();
                            }
                            Alert.alert("알림", "수정 중 오류가 발생했습니다.");
                        } finally {
                            setSubmitting(false);
                        }
                    },
                },
            ],
            {
                cancelable: true,
                // Android: 바깥을 누르거나 뒤로 가기로 닫으면 취소 버튼 대신 이것만 불린다
                onDismiss: () => setSubmitting(false),
            },
        );
    };

    // 삭제 핸들러
    const handleDelete = () => {
        const sale_id = data?.id;

        Alert.alert(
            "삭제 확인",
            "매출을 삭제하시겠습니까?",
            [
                { text: "취소", style: "cancel", onPress: () => {} },
                {
                    text: "삭제",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            await dispatch(deleteSaleById(sale_id));
                            Alert.alert("알림", "매출이 삭제되었습니다.");
                            navigation.goBack();
                        } catch (error) {
                            console.log(describeError(error));
                            Alert.alert("알림", "삭제 중 오류가 발생했습니다.");
                        }
                    },
                },
            ],
            { cancelable: true },
        );
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={"padding"}
            keyboardVerticalOffset={Platform.OS === "ios" ? 64 : 32} // 헤더 높이만큼 조정
        >
            <Formik
                initialValues={initialValues}
                validationSchema={SaleSchema}
                onSubmit={mode === "view" ? handleUpdate : handleRegister}
                enableReinitialize
                validateOnChange={false}
            >
                {({
                    handleChange,
                    handleBlur,
                    handleSubmit,
                    setFieldValue,
                    validateForm,
                    values,
                    errors,
                    touched,
                    isSubmitting,
                    isValid,
                    dirty,
                }) => {
                    // 핵심: useMemo로 value를 감싸줍니다!
                    const treatmentInputValue = useMemo(
                        () => [values.treatmentList, values.extraPrices],
                        [values.treatmentList, values.extraPrices],
                    );

                    return (
                        <View style={styles.formContainer}>
                            <ValidateOnValuesChange
                                values={values}
                                validateForm={validateForm}
                            />
                            <ScrollView
                                ref={scrollViewRef}
                                style={styles.scrollView}
                                contentContainerStyle={styles.scrollContent}
                                keyboardShouldPersistTaps="handled"
                                showsVerticalScrollIndicator={false}
                            >
                                <View style={styles.inputContainer}>
                                    <View
                                        onLayout={(event) =>
                                            handleInputLayout("name", event)
                                        }
                                    >
                                        <CustomerSearchInput
                                            id="name"
                                            label="고객명"
                                            useBlur={false}
                                            value={values.name}
                                            choice={values.customerChoice}
                                            onChangeText={(
                                                customerId,
                                                name,
                                                customerChoice,
                                            ) => {
                                                setFieldValue(
                                                    "customerChoice",
                                                    customerChoice,
                                                );
                                                setFieldValue(
                                                    "customerId",
                                                    customerId,
                                                );
                                                setFieldValue("name", name);
                                            }}
                                            onBlur={handleBlur("name")}
                                            onFocus={() => {
                                                if (isDeletedCustomer) {
                                                    setShowLockedNotice(true);
                                                    return;
                                                }
                                                scrollToInput("name");
                                            }}
                                            errorText={
                                                isDeletedCustomer
                                                    ? showLockedNotice
                                                        ? lockedNotice
                                                        : errors.name
                                                    : touched.name &&
                                                      errors.name
                                            }
                                            readOnly={isDeletedCustomer}
                                            mode={mode}
                                        />
                                    </View>
                                    <View
                                        onLayout={(event) =>
                                            handleInputLayout("saleDate", event)
                                        }
                                    >
                                        <DateInput
                                            id="saleDate"
                                            label="시술일"
                                            useBlur={false}
                                            value={values.saleDate}
                                            onChangeDate={(date) =>
                                                setFieldValue("saleDate", date)
                                            }
                                            onBlur={handleBlur("saleDate")}
                                            onFocus={() =>
                                                scrollToInput("saleDate")
                                            }
                                            errorText={
                                                touched.saleDate &&
                                                errors.saleDate
                                            }
                                            editable={true}
                                        />
                                    </View>
                                    <View
                                        onLayout={(event) =>
                                            handleInputLayout(
                                                "treatments",
                                                event,
                                            )
                                        }
                                    >
                                        <TreatmentInput
                                            key={registerCount}
                                            id="treatments"
                                            label="시술"
                                            useBlur={false}
                                            value={treatmentInputValue}
                                            onBlur={handleBlur("treatmentList")}
                                            onFocus={() =>
                                                scrollToInput("treatments")
                                            }
                                            errorText={
                                                touched.treatmentList &&
                                                errors.treatmentList
                                            }
                                            onTreatmentDataChange={({
                                                treatments,
                                                extraPrices,
                                            }) => {
                                                setFieldValue(
                                                    "treatmentList",
                                                    treatments,
                                                );
                                                setFieldValue(
                                                    "extraPrices",
                                                    extraPrices,
                                                );
                                            }}
                                            onTotalAmountChange={(amount) =>
                                                setFieldValue(
                                                    "totalAmount",
                                                    amount,
                                                )
                                            }
                                        />
                                    </View>
                                    <View
                                        onLayout={(event) =>
                                            handleInputLayout(
                                                "paymentType",
                                                event,
                                            )
                                        }
                                    >
                                        <TypeInput
                                            id="paymentType"
                                            label="결제 유형"
                                            useBlur={false}
                                            value={values.paymentType}
                                            options={["현금", "카드"]}
                                            onChange={(val) =>
                                                setFieldValue(
                                                    "paymentType",
                                                    val,
                                                )
                                            }
                                            onBlur={handleBlur("paymentType")}
                                            onFocus={() =>
                                                scrollToInput("paymentType")
                                            }
                                            errorText={
                                                touched.paymentType &&
                                                errors.paymentType
                                            }
                                            editable={true}
                                        />
                                    </View>
                                    <View
                                        onLayout={(event) =>
                                            handleInputLayout("detail", event)
                                        }
                                    >
                                        <DetailInput
                                            id="detail"
                                            label="시술 내용"
                                            useBlur={false}
                                            value={values.detail}
                                            onChangeText={handleChange(
                                                "detail",
                                            )}
                                            onBlur={handleBlur("detail")}
                                            onFocus={() =>
                                                scrollToInput("detail")
                                            }
                                            errorText={
                                                touched.detail && errors.detail
                                            }
                                            editable={true}
                                        />
                                    </View>
                                </View>
                                {/* ScrollView 내부 여백 추가 - 키보드를 위한 충분한 공간 확보 */}
                                <View style={styles.bottomSpacing} />
                            </ScrollView>

                            <View style={styles.fixedBottomContainer}>
                                <View style={styles.totalContainer}>
                                    <Text style={styles.totalText}>
                                        금액:{" "}
                                        {values.totalAmount.toLocaleString()}원
                                    </Text>
                                </View>
                                <View style={styles.submitContainer}>
                                    {isSubmitting ? (
                                        <ActivityIndicator
                                            size="small"
                                            color={colors.purple}
                                            style={{ marginTop: 10 }}
                                        />
                                    ) : mode === "view" ? (
                                        <View style={styles.submitButtons}>
                                            <SubmitButton
                                                title={"수정"}
                                                onPress={handleSubmit}
                                                size={"small"}
                                                disable={!isValid || !dirty}
                                            />
                                            <SubmitButton
                                                title={"삭제"}
                                                size={"small"}
                                                onDelete={handleDelete}
                                            />
                                        </View>
                                    ) : (
                                        <SubmitButton
                                            title={"등록"}
                                            onPress={handleSubmit}
                                            disable={!isValid || !dirty}
                                        />
                                    )}
                                </View>
                            </View>
                        </View>
                    );
                }}
            </Formik>
        </KeyboardAvoidingView>
    );
};

export default SaleForm;

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    formContainer: {
        flex: 1,
        backgroundColor: colors.backgroundPurple,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
    },
    inputContainer: {
        flex: 1,
        gap: 16,
        paddingHorizontal: 20,
        paddingVertical: 24,
    },
    bottomSpacing: {
        height: Platform.OS === "ios" ? 300 : 250, // 키보드 높이보다 조금 더 큰 여백
    },
    fixedBottomContainer: {
        backgroundColor: colors.backgroundPurple,
    },
    submitContainer: {
        backgroundColor: "#fff",
        paddingVertical: 10,
        paddingHorizontal: 20,
    },
    totalContainer: {
        borderBottomColor: colors.backgroundPurple,
        borderBottomWidth: 1,
        paddingHorizontal: 24,
        paddingVertical: 16,
        backgroundColor: "#fff",
        ...commonStyles.dropShadow,
        shadowOffset: { width: 0, height: -1 },
        borderTopLeftRadius: 16,
        borderTopRightRadius: 16,
    },
    totalText: {
        fontFamily: "nanumSquareEB",
        fontSize: normalizeFont(20),
        letterSpacing: -1,
        color: colors.purple,
    },
    submitButtons: {
        flexDirection: "row",
        gap: 12,
        justifyContent: "center",
        alignItems: "center",
    },
});

// components/AutocompleteInput.js
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  View,
  FlatList,
  ScrollView,
  TouchableOpacity,
  Text,
  Keyboard,
  TouchableWithoutFeedback,
  StyleSheet,
  Platform,
} from "react-native";
import BaseInput from "./BaseInput";
import colors from "../../styles/color";
import { Ionicons } from "@expo/vector-icons";
import { normalizeFont } from "../../utils/responsive";
import { commonStyles } from "../../styles/commonStyles";
import { useSelector } from "react-redux";
import {
  getSnippetWithKeyword,
  highlightMatchedText,
} from "../../utils/searchUtils";
import {
  CUSTOMER_CHOICE,
  isUnselected,
  resolveTypedChoice,
  searchCustomers,
} from "../../utils/customerChoice";

// 등록 모드: 입력값과 선택 상태(choice, CUSTOMER_CHOICE)를 폼이 들고 있고,
//   바뀔 때마다 onChangeText(customerId, name, choice)로 알린다
// 수정 모드(view): 기존 손님을 골랐을 때만 onChangeText(customerId, name)를 부른다
const CustomerSearchInput = ({
  label,
  value,
  choice,
  placeholder,
  keyExtractor,
  onChangeText,
  minLength = 1,
  errorText,
  mode,
  readOnly = false,
  onFocus,
}) => {
  const inputRef = useRef(null);
  const isRegister = mode !== "view";
  const [viewText, setViewText] = useState(value);
  const searchText = isRegister ? value : viewText;
  const [isActive, setIsActive] = useState(false);
  const isNew = choice === CUSTOMER_CHOICE.QUICK;

  // Redux에서 고객 리스트 가져오기
  const customers = useSelector((state) => state.customer.list || []);

  const query = isRegister ? searchText.trim() : searchText;
  const results = useMemo(
    () =>
      !isActive || query.length < minLength
        ? []
        : searchCustomers(customers, query),
    [query, isActive, customers, minLength]
  );
  // 입력값이 있으면 검색 결과가 없어도 보여 준다. 아직 고르지 않았으면 목록을 닫아도 남긴다
  // (등록을 막는 에러가 이 항목을 누르라고 안내하므로)
  const showNewItem =
    isRegister &&
    !isNew &&
    query.length > 0 &&
    (isActive || isUnselected(choice));

  const changeText = (text) => {
    if (isRegister) {
      // 이름을 고치면 고른 손님이 풀린다
      onChangeText(-1, text, resolveTypedChoice(customers, text));
    } else {
      setViewText(text);
    }
  };

  // 아무것도 고르지 않은 사이 손님 목록이 바뀌면 검색 결과가 있는지 다시 판단한다
  useEffect(() => {
    if (!isUnselected(choice)) return;
    const next = resolveTypedChoice(customers, searchText);
    if (next !== choice) onChangeText(-1, searchText, next);
  }, [customers, searchText, choice]);

  const handleSelect = (item) => {
    setViewText(item.name);
    setIsActive(false);
    onChangeText(item.id, item.name, CUSTOMER_CHOICE.EXISTING);
    inputRef.current?.blur();
  };

  const handleSelectNew = () => {
    setIsActive(false);
    onChangeText(-1, query, CUSTOMER_CHOICE.NEW);
    inputRef.current?.blur();
  };

  // "신규고객" 버튼: 이름 없이 빠르게 등록. 다시 누르면 취소
  const handleNewCustomer = () => {
    setIsActive(false);
    if (isNew) {
      changeText("");
    } else {
      onChangeText(-1, "신규고객님", CUSTOMER_CHOICE.QUICK);
    }
    inputRef.current?.blur();
  };

  return (
    <TouchableWithoutFeedback
      onPress={() => {
        Keyboard.dismiss();
        setIsActive(false);
      }}
      accessible={false}
    >
      <View style={styles.container}>
        {readOnly && (
          <TouchableOpacity
            style={styles.readOnlyOverlay}
            onPress={() => onFocus?.()}
            activeOpacity={0.7}
          />
        )}
        <View style={{ flexDirection: "row" }}>
          <BaseInput
            label={label}
            errorText={errorText}
            useBlur={false}
            readOnly={isNew || readOnly}
            inputProps={{
              ref: inputRef,
              value: searchText,
              onChangeText: (text) => {
                if (readOnly) return;
                changeText(text);
              },
              onFocus: () => {
                if (readOnly) {
                  onFocus?.();
                  return;
                }
                setIsActive(true);
              },
              placeholder,
              style: styles.input,
            }}
            rightIcon={
              !readOnly && searchText.length > 0 && (
                <TouchableOpacity onPress={() => changeText("")}>
                  <Ionicons name="close" size={20} color={colors.purple} />
                </TouchableOpacity>
              )
            }
            specialButton={
              mode !== "view" && !readOnly && (
                <View
                  style={[
                    styles.specialButtonContainer,
                    isNew
                      ? { backgroundColor: colors.purple }
                      : { backgroundColor: "#fff" },
                  ]}
                >
                  <TouchableOpacity
                    style={styles.specialButton}
                    onPress={handleNewCustomer}
                  >
                    <Text
                      style={[
                        styles.specialButtonText,
                        isNew ? { color: "#fff" } : { color: colors.purple },
                      ]}
                    >
                      신규고객
                    </Text>
                  </TouchableOpacity>
                </View>
              )
            }
          />
        </View>
        {choice === CUSTOMER_CHOICE.NEW && (
          <Text style={styles.newCustomerNotice}>
            {`'${query}'님은 새 고객으로 등록돼요`}
          </Text>
        )}
        {!readOnly && (results.length > 0 || showNewItem) && (
          <View style={isRegister && styles.list}>
            {results.length > 0 && (
              // 바깥 ScrollView와 별도로 스크롤되는 목록이라, 높이를 고정해 가상화가 동작한다.
              // Context를 비워 "ScrollView 안의 VirtualizedList" 개발 경고만 끈다
              <ScrollView.Context.Provider value={null}>
                <FlatList
                  // 검색어가 바뀌면 맨 위부터 보이게 한다
                  key={isRegister ? query : undefined}
                  data={results}
                  keyExtractor={keyExtractor}
                  renderItem={({ item, index }) => (
                    // iOS는 목록의 조상(바깥 TouchableWithoutFeedback)이 터치를 잡으면 스크롤을 막는다.
                    // 구분선에서 시작한 드래그도 스크롤되게 행이 터치를 받는다
                    <View
                      onStartShouldSetResponder={isRegister ? () => true : undefined}
                    >
                      <TouchableOpacity
                        style={styles.customerItem}
                        onPress={() => handleSelect(item)}
                      >
                        <View style={{ gap: 4 }}>
                          <Text style={styles.customerName}>
                            {highlightMatchedText(
                              `${item.name} 고객님`,
                              query
                            )}
                          </Text>
                          <Text style={styles.numOfVisits}>
                            {item.num_of_visits
                              ? `${item.num_of_visits}회 방문`
                              : "미방문"}
                          </Text>
                        </View>
                        <View style={styles.infoBox}>
                          <Text
                            style={styles.detail}
                            numberOfLines={1}
                            ellipsizeMode="tail"
                          >
                            {highlightMatchedText(
                              getSnippetWithKeyword(item.detail || "", query),
                              query
                            )}
                          </Text>
                          <Text style={styles.detail}>
                            {highlightMatchedText(
                              item.phone_number || "",
                              query
                            )}
                          </Text>
                        </View>
                      </TouchableOpacity>
                      {index < results.length - 1 && (
                        <View style={styles.divideLine} />
                      )}
                    </View>
                  )}
                  style={isRegister ? styles.resultList : styles.list}
                  // 수정 모드는 바깥 ScrollView가 스크롤을 맡는다
                  scrollEnabled={isRegister}
                  nestedScrollEnabled={isRegister}
                  keyboardShouldPersistTaps="handled"
                />
              </ScrollView.Context.Provider>
            )}
            {showNewItem && (
              <>
                {results.length > 0 && <View style={styles.divideLine} />}
                <TouchableOpacity
                  style={styles.newCustomerItem}
                  onPress={handleSelectNew}
                >
                  <Text style={styles.newCustomerText}>
                    {`+ '${query}' 새 고객으로 등록`}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
      </View>
    </TouchableWithoutFeedback>
  );
};

export default CustomerSearchInput;

// 스타일 유지, listContainer 추가
const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
  input: {
    flex: 1,
    fontSize: normalizeFont(16),
    fontFamily: "nanumSquareR",
  },
  list: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderTopColor: colors.purple,
    borderTopWidth: 1,
    borderRadius: 8,
    backgroundColor: "#fff",
    ...commonStyles.dropShadow,
  },
  specialButtonContainer: {
    ...Platform.select({
      android: { height: "120%" },
      ios: { height: "180%" },
    }),
    width: "16%",
    position: "absolute",
    right: 0,
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    borderLeftWidth: 1,
    borderLeftColor: colors.purple,
  },
  specialButton: {
    height: "100%",
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  specialButtonText: {
    fontFamily: "nanumSquareEB",
    width: 24,
    textAlign: "center",
    fontSize: normalizeFont(10),
    color: colors.purple,
    numberOfLines: 2,
  },
  customerItem: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  // 손님 4~5명이 보이는 높이. 마지막 줄이 잘려 보여 스크롤할 수 있음을 알 수 있다
  resultList: {
    maxHeight: normalizeFont(230),
  },
  newCustomerItem: {
    width: "100%",
    paddingVertical: 8,
  },
  newCustomerText: {
    color: colors.purple,
    fontFamily: "nanumSquareEB",
    fontSize: normalizeFont(14),
    letterSpacing: -0.5,
  },
  newCustomerNotice: {
    marginTop: 4,
    textAlign: "right",
    color: colors.purple,
    fontFamily: "nanumSquareR",
    fontSize: normalizeFont(12),
    letterSpacing: -0.5,
  },
  customerName: {
    color: colors.purple,
    fontFamily: "gamtanDotumR",
    fontSize: normalizeFont(16),
    letterSpacing: -0.5,
  },
  numOfVisits: {
    color: colors.purple,
    fontFamily: "nanumSquareR",
    fontSize: normalizeFont(8),
    letterSpacing: -0.5,
  },
  infoBox: { gap: 2, maxWidth: "50%" },
  detail: {
    color: colors.lightPurple,
    fontFamily: "nanumSquareB",
    fontSize: normalizeFont(10),
    letterSpacing: -0.5,
    alignSelf: "flex-end",
  },
  divideLine: { height: 1, backgroundColor: colors.purple, marginVertical: 8 },
  readOnlyOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
  },
});

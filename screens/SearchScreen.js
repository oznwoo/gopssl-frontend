import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Keyboard,
  Pressable,
  Platform,
  RefreshControl,
  Text,
  ActivityIndicator,
} from "react-native";
import { Ionicons, Feather } from "@expo/vector-icons";
import { useDispatch, useSelector } from "react-redux";
import CustomerList from "../components/CustomerList";
import FloatingExpandedButton from "../components/FloatingExpandedButton";
import colors from "../styles/color";
import { normalizeFont } from "../utils/responsive";
import { getAllCustomer } from "../actions/customerActions";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { describeError } from "../utils/describeError";

const SearchScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const customers = useSelector((state) => state.customer.list);
  const [searchText, setSearchText] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    const fetchCustomers = async () => {
      // 이미 고객 목록이 있다면 재요청하지 않음 (체감 속도 개선)
      if (customers && customers.length > 0) {
        return;
      }

      console.time("getAllCustomer_initial");
      setLoading(true);
      try {
        await dispatch(getAllCustomer());
      } catch (err) {
        console.log("고객 목록 초기 로딩 실패:", describeError(err));
      } finally {
        setLoading(false);
        console.timeEnd("getAllCustomer_initial");
      }
    };

    fetchCustomers();
    // 화면을 처음 열 때 한 번만 조회한다. customers를 의존성에 넣으면 손님 0명 계정에서
    // 빈 목록 응답(매번 새 배열)마다 effect가 다시 돌아 끝없이 재조회된다 (#53).
    // 이후 갱신은 당겨서 새로고침과 등록·수정·삭제·복원 뒤의 getAllCustomer가 맡는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  const handleClearText = () => setSearchText("");

  // 새로고침 핸들러
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await dispatch(getAllCustomer());
    } catch (err) {
      console.log("새로고침 실패:", describeError(err));
    } finally {
      setRefreshing(false);
    }
  }, [dispatch]);

  return (
    <Pressable style={styles.pageContainer} onPress={Keyboard.dismiss}>
      <View style={[styles.headerContainer, { paddingTop: insets.top }]}>
        <View
          style={[
            styles.inputContainer,
            Platform.OS === "android" && { marginTop: 8 },
          ]}
        >
          <Feather name="search" size={20} color={colors.purple} />
          <TextInput
            ref={inputRef}
            placeholder="검색어를 입력해주세요"
            placeholderTextColor={`${colors.purple}99`}
            style={styles.searchInput}
            value={searchText}
            onChangeText={setSearchText}
          />
          {searchText.length > 0 && (
            <TouchableOpacity onPress={handleClearText}>
              <Ionicons name="close" size={20} color={colors.purple} />
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.horizontalLine}></View>
      </View>

      <View style={styles.contentContainer}>
        {loading && customers.length === 0 ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.purple} />
            <Text style={styles.loadingText}>고객 목록을 불러오는 중...</Text>
          </View>
        ) : (
          <>
            {/* 📋 고객 리스트 */}
            <CustomerList
              customers={customers}
              searchText={searchText}
              onItemPress={(id) =>
                navigation.navigate("Customer", { mode: "view", itemId: id })
              }
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={colors.purple} // iOS 인디케이터 색상
                  colors={[colors.purple, colors.green]} // Android 인디케이터 색상
                  progressBackgroundColor="#fff" // Android 배경색
                />
              }
            />
            {loading && (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="small" color={colors.purple} />
              </View>
            )}
          </>
        )}
      </View>
      {/* ➕ 플로팅 버튼 */}
      <FloatingExpandedButton style={styles.plusButton} />
    </Pressable>
  );
};

export default SearchScreen;

const styles = StyleSheet.create({
  pageContainer: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  headerContainer: {
    backgroundColor: `${colors.purple}12`,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 12,
    marginTop: 3,
    marginBottom: 8,
    padding: 6,
    borderRadius: 12,
    backgroundColor: `${colors.purple}12`,
  },
  headerTitle: {
    fontFamily: "nanumSquareB",
    fontSize: normalizeFont(20),
    letterSpacing: -0.5,
    color: colors.purple,
  },
  searchInput: {
    flex: 1,
    fontFamily: "nanumSquareB",
    fontSize: normalizeFont(16),
    letterSpacing: -1,
    paddingVertical: 4,
  },
  contentContainer: { flex: 1, justifyContent: "center" },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 12,
    fontFamily: "nanumSquareB",
    fontSize: normalizeFont(14),
    color: colors.purple,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF80",
  },
  plusButton: {
    position: "absolute",
    right: 20,
    bottom: 20,
  },
});

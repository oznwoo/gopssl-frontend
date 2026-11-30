@../AGENTS.md

# Gopssl — 프로젝트 컨텍스트

> AI 어시스턴트를 위한 프로젝트 전체 컨텍스트 파일.
> 코드 작성 전 반드시 이 파일을 먼저 읽을 것.

## 프로젝트 개요

**Gopssl**은 미용실 원장을 위한 모바일 매출/고객 관리 앱이다.
- 플랫폼: iOS + Android (Expo managed workflow)
- 목적: 포트폴리오 + 앱스토어 배포
- 백엔드: FastAPI (`https://gopssl-backend.onrender.com`)

---

## 기술 스택

| 영역 | 현재 사용 | 비고 |
|------|----------|------|
| 프레임워크 | React Native 0.79 + Expo 53 | New Architecture 활성화 |
| 언어 | JavaScript | TypeScript 마이그레이션 예정 |
| 네비게이션 | React Navigation v7 (Stack + BottomTab) | Expo Router 전환 예정 |
| 전역 상태 | Redux Toolkit + react-redux | Zustand 전환 예정 |
| 서버 상태/캐싱 | useState 직접 구현 | TanStack Query 도입 예정 |
| HTTP 클라이언트 | Axios (인터셉터 포함) | |
| 폼 관리 | Formik + Yup | |
| 스타일링 | StyleSheet.create | NativeWind 전환 예정 |
| 차트 | react-native-gifted-charts | |
| 캘린더 | react-native-calendars | |
| 아이콘 | @expo/vector-icons (Ionicons, FontAwesome5/6) | |
| 검색 최적화 | lodash.debounce (500ms) | |
| 로컬 저장소 | AsyncStorage | 토큰(JWT)만 expo-secure-store (`utils/tokenStorage.js`) |
| 배포 | Expo EAS Build 예정 | |

---

## 디렉터리 구조

```
Gopssl-frontend/
├── App.js                    # 엔트리포인트, 폰트 로드, Redux Provider
├── app.json                  # Expo 설정 (newArchEnabled: true)
├── index.js                  # registerRootComponent
│
├── navigation/
│   ├── AppNavigator.js       # isAuthenticated 분기 (Auth / Main)
│   ├── AuthNavigator.js      # 비로그인 플로우 (Start, AddressSearch)
│   └── MainNavigator.js      # BottomTab + Stack 중첩
│
├── screens/
│   ├── StartScreen.js        # 로그인/회원가입 진입
│   ├── DailySalesScreen.js   # 날짜별 매출 (탭 홈)
│   ├── SearchScreen.js       # 고객 검색
│   ├── SalesComparisionScreen.js  # 월별 매출 비교 차트
│   ├── SettingScreen.js      # 설정
│   ├── CustomerScreen.js     # 고객 등록/수정/조회
│   ├── SaleScreen.js         # 매출 등록/수정/조회
│   ├── ProfileScreen.js      # 프로필 수정
│   └── AddressSearchScreen.js # 주소 검색 (카카오 API)
│
├── components/
│   ├── Input/                # BaseInput, DateInput, TreatmentInput 등
│   ├── CustomerForm.js
│   ├── SaleForm.js
│   ├── SaleItem.js
│   ├── SalesBarChart.js
│   ├── YearlyComparisionChart.js
│   ├── DateHeader.js
│   ├── FloatingExpandedButton.js
│   ├── FormHeader.js
│   └── SubmitButton.js
│
├── actions/                  # Redux thunk API 호출
│   ├── authActions.js
│   ├── customerActions.js
│   ├── saleActions.js
│   ├── saleStatisticsActions.js
│   ├── treatmentActions.js
│   ├── userActions.js
│   └── addressActions.js
│
├── store/
│   ├── store.js
│   ├── authSlice.js          # user, token, isAuthenticated
│   └── treatmentSlice.js     # treatments[], loading, error
│
├── schemas/                  # Yup 유효성 스키마
│   ├── signInSchema.js
│   ├── signUpSchema.js
│   ├── CustomerSchema.js
│   ├── SaleSchema.js
│   ├── InfoSchema.js
│   └── UserSchema.js
│
├── constants/
│   ├── baseURL.js            # axios 인스턴스 + JWT 인터셉터
│   └── formTypes.js          # FORM_TYPES enum
│
├── styles/
│   ├── color.js              # 컬러 팔레트
│   └── commonStyles.js       # 공통 스타일 (dropShadow 등)
│
├── utils/
│   └── format.js             # formatNumber, formatKoreanDate
│
└── assets/
    └── fonts/                # BagelFatOne, GamtanRoad, NanumSquare, TJJoyofsinging
```

---

## 버전 규칙

> **에이전트는 진우가 명시적으로 지시하기 전까지 versionName(`app.json`의 `version`)을 절대 올리지 않는다.**
> 빌드·PR 작업에 버전 변경을 끼워 넣지 않는다. 올려야 할 것 같으면 제안만 한다.

### 번호 두 가지

| | versionName | versionCode (iOS: buildNumber) |
|---|---|---|
| 위치 | `app.json`의 `expo.version` | EAS 서버 (`appVersionSource: "remote"`) |
| 의미 | 출시 단위 이름 (사용자에게 보임) | 빌드 단위 번호 |
| 올리는 사람 | **진우가 지시할 때만** | EAS `autoIncrement`가 빌드마다 자동 +1 |
| 형식 | 숫자 세 자리 `주.부.수` (iOS가 `-beta` 같은 꼬리표를 거부) | 정수 |

설정 화면 하단에 `앱 버전 1.1.0 (5)` = `versionName (versionCode)`로 표시된다.

### 어느 자리를 올리나 (Semantic Versioning)

| 자리 | 언제 | 예시 |
|---|---|---|
| 수 `1.0.0 → 1.0.1` | 버그 수정, 문구·간격 다듬기 (사용자가 새로 배울 것 없음) | 코치마크 위치, 탭 바 여백 |
| 부 `1.0.x → 1.1.0` | 사용자가 새로 쓸 수 있는 기능 추가. 수는 0으로 | 코치마크 투어, 어제 리포트 |
| 주 `1.x.x → 2.0.0` | 화면 구조 전면 개편, 강제 업데이트, 데이터 구조 변경 | 리빌드 로드맵 완료 시점 |

여러 종류가 섞이면 가장 큰 쪽 하나만 올린다.

### 내부 테스트와 출시

- 내부 테스트 빌드는 **versionName을 그대로 두고** versionCode만 올라간다: `1.1.0 (5)` → `1.1.0 (6)` → …
- 빌드+내부 테스트 제출: `npm run release:internal` (`dev` 최신 커밋에서)
- 비공개 테스트·정식 출시로 승격하기 전에 진우가 다음 versionName을 정한다.

---

## 참고 파일

- [API 명세](./api.md)
- [데이터 모델](./data-model.md)
- [디자인 시스템](./design-system.md)
- [리빌드 로드맵](./rebuild-roadmap.md)

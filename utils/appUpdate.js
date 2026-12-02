// 앱 업데이트 안내(#58)의 판단 로직. React 밖에서 테스트할 수 있게 순수 함수로 둔다.

const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

// "X.Y.Z"를 숫자별로 비교한다 (문자열 비교로는 "1.10.0" < "1.9.0"이 된다).
// a < b: -1, 같음: 0, a > b: 1. 한쪽이라도 X.Y.Z 형식이 아니면 null
export const compareVersions = (a, b) => {
  if (!VERSION_PATTERN.test(a) || !VERSION_PATTERN.test(b)) return null;
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1;
  }
  return 0;
};

export const UPDATE_KIND = { FORCE: "force", OPTIONAL: "optional" };

// 내 버전(current)과 서버 값(latest, min)으로 필요한 안내를 정한다.
// UPDATE_KIND.FORCE / UPDATE_KIND.OPTIONAL / null(안내 없음)
// - latest와 min은 따로 판단한다. 하나가 null이거나 형식이 틀려도 다른 하나는 동작한다
// - min > latest는 서버 설정 실수로 보고 강제하지 않는다 (받을 버전이 없는데 앱이 잠기지 않게)
// - current가 null이거나 형식이 틀리면 비교 결과가 모두 null이라 안내하지 않는다
export const resolveUpdateKind = ({ current, latest, min }) => {
  const belowMin = compareVersions(current, min) === -1;
  const belowLatest = compareVersions(current, latest) === -1;
  const minAboveLatest = compareVersions(min, latest) === 1;
  if (belowMin && !minAboveLatest) return UPDATE_KIND.FORCE;
  if (belowLatest) return UPDATE_KIND.OPTIONAL;
  return null;
};

export const HOME_BANNER = { UPDATE: "update", FEEDBACK: "feedback" };

// 홈 상단 배너 자리(하나)에 무엇을 띄울지 정한다. HOME_BANNER 값 또는 null.
// 우선순위: 강제 업데이트 모달 > 코치마크 > 업데이트 배너 > 의견 보내기 배너
// - updateReady: 업데이트 확인(서버 응답·숨김 날짜)이 끝났는지. 끝나기 전에는 비워 둔다
//   (의견 배너가 먼저 떴다가 업데이트 배너로 바뀌지 않게)
// - updateHiddenDate: 업데이트 배너 X를 누른 KST 날짜. 오늘이면 의견 배너 차례
// - feedbackVisible: 의견 배너 자체 조건 (utils/feedback.js)
export const resolveHomeBanner = ({
  updateReady,
  updateKind,
  updateHiddenDate,
  today,
  tourPending,
  feedbackVisible,
}) => {
  if (!updateReady || updateKind === UPDATE_KIND.FORCE || tourPending) {
    return null;
  }
  if (updateKind === UPDATE_KIND.OPTIONAL && updateHiddenDate !== today) {
    return HOME_BANNER.UPDATE;
  }
  return feedbackVisible ? HOME_BANNER.FEEDBACK : null;
};

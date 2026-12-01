// 홈 상단 피드백 배너를 띄울지 정한다 (#51). 모두 만족할 때만 true.
// - enabled: 서버 GET /app-config의 feedback_banner_enabled. 아직 모르거나 실패했으면 false
// - tourPending: 홈 코치마크가 예정됐거나 떠 있음 (state.tour.requested || active).
//   기존 계정은 코치마크가 자동으로 뜨지 않으므로 "본 것"으로 친다
// - hiddenDate: 오늘 X를 눌렀거나 의견을 보낸 KST 날짜. 오늘과 같으면 숨김, 다음 날 다시 뜬다
export const shouldShowFeedbackBanner = ({
  enabled,
  tourPending,
  hiddenDate,
  today,
}) => enabled === true && !tourPending && hiddenDate !== today;

// 보내기 결과(FEEDBACK_RESULT 값) → 화면 처리.
// - 성공: 시트 닫기 + 입력 비우기 + 오늘 배너 숨김 + 감사 토스트
// - 429 / 그 외 실패: 시트를 열어 둔 채 입력을 남기고 안내 문구만 보여 준다
export const feedbackOutcome = (result) => {
  if (result === "ok") {
    return {
      closeSheet: true,
      clearDraft: true,
      hideBannerToday: true,
      toast: "보내주셔서 감사해요",
      error: null,
    };
  }
  return {
    closeSheet: false,
    clearDraft: false,
    hideBannerToday: false,
    toast: null,
    error:
      result === "rate_limited"
        ? "잠시 후 다시 보내주세요"
        : "전송에 실패했어요. 다시 시도해 주세요",
  };
};

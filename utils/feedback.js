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

// 보내기 한 번의 흐름 (#51). React 밖에서 테스트할 수 있게 부수 효과를 ui로 받는다.
// - isAttached(): 이 요청이 아직 시트에 붙어 있는지. 보내는 중 시트를 닫으면 false가 된다
// - isSameSession(): 요청을 보낸 뒤 로그아웃·재로그인이 없었는지
// 규칙
// - 로그아웃됐으면 결과를 모두 버린다 (지난 계정의 숨김 기록을 다시 쓰지 않게)
// - 닫은 뒤 늦게 온 응답: 실패는 무시, 성공이면 초안 삭제·오늘 숨김만 조용히 (토스트 없음).
//   초안은 보낸 내용과 같을 때만 지운다 (닫은 뒤 다시 열어 고쳐 쓰는 중이면 남긴다)
// - isSending은 어떤 경로로든 false로 돌아온다 (finally). 닫힌 요청은 닫을 때 이미 false
// - pending(보내기 잠금)은 시트와 상관없이 요청이 끝날 때 풀린다 (finally, 무조건).
//   보내는 중 닫았다 다시 열어도 같은 내용을 두 번 보내지 않게 한다
export const runFeedbackSubmission = async ({
  content,
  send,
  isAttached,
  isSameSession,
  ui,
}) => {
  ui.setPending(true);
  ui.setSending(true);
  ui.setError(null);
  let result = "failed";
  try {
    result = await send(content);
  } catch (e) {
    result = "failed";
  } finally {
    ui.setPending(false);
    if (isAttached()) ui.setSending(false);
  }

  if (!isSameSession()) return "discarded";

  if (!isAttached()) {
    if (result !== "ok") return "ignored";
    ui.clearDraftIf(content);
    ui.hideBannerToday();
    return "applied_silently";
  }

  const outcome = feedbackOutcome(result);
  ui.setError(outcome.error);
  if (outcome.closeSheet) ui.closeSheet();
  if (outcome.clearDraft) ui.clearDraftIf(content);
  if (outcome.hideBannerToday) ui.hideBannerToday();
  if (outcome.toast) ui.showToast(outcome.toast);
  return "applied";
};

// 보내기 버튼을 누를 수 있는지. 모두 만족해야 한다
// - 개인정보 수집·이용에 동의함 (선택 동의. 동의하지 않으면 보낼 수 없음)
// - 내용이 공백만이 아님
// - 이전 요청이 끝났음 (시트를 닫았다 다시 연 경우 포함)
export const canSubmitFeedback = ({ draft, isSending, isPending, consented }) =>
  consented === true && !isSending && !isPending && draft.trim().length > 0;

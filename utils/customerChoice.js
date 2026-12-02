// 매출 등록 화면에서 손님을 어떻게 정했는지 (#61). 폼의 customerChoice 값
export const CUSTOMER_CHOICE = {
  EXISTING: "existing", // 검색 결과에서 기존 손님을 고름
  NEW: "new", // "+ '이름' 새 고객으로 등록"을 누름
  QUICK: "quick", // "신규고객" 버튼 (이름 없이 등록)
  HAS_RESULTS: "has_results", // 이름만 입력, 검색 결과가 있음 → 골라야 등록 가능
  NO_RESULTS: "no_results", // 이름만 입력, 검색 결과가 없음 → 자동으로 새 고객
};

// 이름·전화번호·메모에 검색어가 들어 있는 손님
export const searchCustomers = (customers, text) => {
  const lower = text.toLowerCase();
  return customers.filter(
    (c) =>
      c.name?.toLowerCase().includes(lower) ||
      c.phone_number?.includes(lower) ||
      c.detail?.toLowerCase().includes(lower)
  );
};

// 이름만 입력하고 아무것도 고르지 않았을 때의 상태.
// 기준은 이름이 같은지가 아니라 검색 결과가 하나라도 보이는지다. 앞뒤 공백은 무시한다
export const resolveTypedChoice = (customers, text) => {
  const query = text.trim();
  return query && searchCustomers(customers, query).length > 0
    ? CUSTOMER_CHOICE.HAS_RESULTS
    : CUSTOMER_CHOICE.NO_RESULTS;
};

// 입력한 이름으로 새 손님을 만들 상태인지 ("신규고객" 버튼은 이름을 보내지 않으므로 제외)
export const isNamedNewCustomer = (choice) =>
  choice === CUSTOMER_CHOICE.NEW || choice === CUSTOMER_CHOICE.NO_RESULTS;

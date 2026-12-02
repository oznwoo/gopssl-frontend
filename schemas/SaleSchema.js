import * as Yup from "yup";
import { CUSTOMER_CHOICE } from "../utils/customerChoice";

export const SaleSchema = Yup.object().shape({
  // customerChoice는 등록 모드에만 있다 (수정 모드는 아래 검사를 건너뛴다)
  name: Yup.string()
    .required("고객명은 필수입니다.")
    .test(
      "not-blank",
      "고객명은 필수입니다.",
      (value, { parent }) => !parent.customerChoice || !!value?.trim()
    )
    .test(
      "customer-chosen",
      "검색된 고객을 선택하거나 '새 고객으로 등록'을 눌러 주세요",
      (value, { parent }) =>
        !value?.trim() || parent.customerChoice !== CUSTOMER_CHOICE.HAS_RESULTS
    )
    .test(
      "new-customer-chosen",
      "'새 고객으로 등록'을 눌러 주세요",
      (value, { parent }) =>
        !value?.trim() || parent.customerChoice !== CUSTOMER_CHOICE.NO_RESULTS
    ),
  saleDate: Yup.string().required("시술일은 필수입니다."),
  paymentType: Yup.string().required("결제 유형은 필수입니다."),
  detail: Yup.string().optional(),

  treatmentList: Yup.array()
    .of(
      Yup.object().shape({
        treatment_id: Yup.number().required(),
        price: Yup.number().required(),
      })
    )
    .when("extraPrices", {
      is: (extraPrices) => !(extraPrices && extraPrices["제품"]),
      then: (schema) =>
        schema
          .min(1, "시술 항목을 하나 이상 선택해주세요.")
          .required("시술 항목은 필수입니다."),
      otherwise: (schema) => schema.optional(),
    }),

  extraPrices: Yup.object()
    .test(
      "is-valid-object",
      "추가 금액 정보가 잘못되었습니다.",
      (value) => typeof value === "object" && value !== null
    )
    .optional(),
});

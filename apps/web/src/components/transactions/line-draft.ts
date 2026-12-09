import type { OverrideReasonCode } from "@workshop/contracts";

export type LineDraft = {
  key: string;
  lineType: "labour" | "part";
  origin: "manual" | "service" | "part";
  serviceId?: string;
  description: string;
  partId: string;
  quantity: string;
  unitPrice: string;
  discountAmount: string;
  mechanicId: string;
  overrideReasonCode: "" | OverrideReasonCode;
};

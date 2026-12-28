import { z } from "zod";
import { isDocumentTypeValidForCountry } from "@shared/documentTypes";
import { isUsStateCode, normalizeCountryCode } from "@shared/residence";

/* N12 (17/dez/2026): contato (e-mail/telefone) é obrigatório só do
 * passageiro principal (índice 0). Os demais herdam o contato dele no
 * servidor (routes.ts: resolvedPrimaryEmail/Phone), então exigir
 * e-mail/telefone de criança/acompanhante travava a reserva à toa.
 * Se um acompanhante preencher, o valor continua validado. */
export const passengerSchema = z.object({
  title: z.enum(["mr", "mrs", "ms", "miss", "dr"]).default("mr"),
  givenName: z.string().min(1, "Required").max(20),
  familyName: z.string().min(1, "Required").max(20),
  bornOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD"),
  gender: z.enum(["m", "f"], { required_error: "Required" }),
  email: z.union([z.string().email("E-mail inválido"), z.literal("")]).optional(),
  phoneNumber: z.union([z.string().min(7, "Mínimo de 7 dígitos").max(20), z.literal("")]).optional(),
  documentType: z.enum(["passport", "national_id", "drivers_license", "travel_document", "other"]).default("passport"),
  documentNumber: z.string().optional(),
  documentExpiryDate: z.string().optional(),
  documentIssuingCountry: z.string().optional(),
  nationality: z.string().optional(),
  type: z.enum(["adult", "child", "infant_without_seat"]).default("adult"),
  loyaltyProgram: z.string().optional(),
  loyaltyNumber: z.string().optional(),
});

export function createBookingSchema(isDocRequired: boolean, t: any) {
  const baseSchema = z.object({
    passengers: z.array(passengerSchema).min(1),
    contactEmail: z.string().email(t("booking.invalid_email")),
    contactPhone: z.string().min(7, t("booking.min_digits", { count: 7 })).max(20),
    /* País de residência primeiro (27/dez/2026): estado americano só
     * é exigido de quem mora nos EUA — quem mora fora não inventa
     * estado. Estado, quando exigido, tem de ser real ("XX" não). */
    residenceCountry: z.string().min(2, t("booking.residence_country") || "País de residência"),
    residenceState: z.string().optional().default(""),
    audioGuideConfirmed: z.boolean().refine(v => v === true, {
      message: t("booking.audio_guide_confirm")
    }),
    termsAccepted: z.boolean().refine(v => v === true, {
      message: t("booking.terms_accept")
    }),
  });

  return baseSchema.superRefine((data, ctx) => {
    const residenceCountry = normalizeCountryCode(data.residenceCountry);
    if (!residenceCountry) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t("booking.residence_country") || "País de residência",
        path: ["residenceCountry"],
      });
    } else if (residenceCountry === "US" && !isUsStateCode(data.residenceState)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t("booking.residence_state") || "Estado de residência (EUA)",
        path: ["residenceState"],
      });
    }
    /* Passageiro principal: contato obrigatório, mesmas mensagens. */
    const primary = data.passengers[0];
    if (primary) {
      if (!primary.email || primary.email.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "E-mail inválido",
          path: ["passengers", 0, "email"],
        });
      }
      if (!primary.phoneNumber || primary.phoneNumber.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Mínimo de 7 dígitos",
          path: ["passengers", 0, "phoneNumber"],
        });
      }
    }
    /* Coerência tipo × país emissor (defeito 18/dez/2026): RG/CPF com
     * emissor United States não passa, mesmo se a tela for contornada. */
    data.passengers.forEach((pax, i) => {
      if (
        pax.documentIssuingCountry &&
        pax.documentIssuingCountry.trim() !== "" &&
        !isDocumentTypeValidForCountry(pax.documentType, pax.documentIssuingCountry)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            t("booking.doc_type_country_mismatch") ||
            "This document type is not issued by the selected country.",
          path: ["passengers", i, "documentType"],
        });
      }
    });
    if (!isDocRequired) return;
    data.passengers.forEach((pax, i) => {
      if (!pax.documentNumber || pax.documentNumber.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("booking.doc_number_required") || "Document number is required",
          path: ["passengers", i, "documentNumber"],
        });
      }
      if (!pax.documentExpiryDate || pax.documentExpiryDate.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("booking.doc_expiry_required") || "Document expiry date is required",
          path: ["passengers", i, "documentExpiryDate"],
        });
      }
      if (!pax.documentIssuingCountry || pax.documentIssuingCountry.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("booking.issuing_country_required") || "Issuing country is required",
          path: ["passengers", i, "documentIssuingCountry"],
        });
      }
      if (!pax.nationality || pax.nationality.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("booking.nationality_required") || "Nationality is required",
          path: ["passengers", i, "nationality"],
        });
      }
    });
  });
}

export type BookingFormValues = {
  passengers: z.infer<typeof passengerSchema>[];
  contactEmail: string;
  contactPhone: string;
  residenceCountry: string;
  residenceState?: string;
  audioGuideConfirmed?: boolean;
  termsAccepted: boolean;
};

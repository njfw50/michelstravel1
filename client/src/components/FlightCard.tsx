/* FlightCard — dense terminal row (Phase 1 site reform, 2026-12-09).
   Kept as the public name other pages import; presentation lives in
   search-terminal.tsx (Senior harmony, 5px radius, honest states).
   The old giant card (one offer ≈ half the viewport) is retired. */
import { useState } from "react";
import type { FlightOffer } from "@shared/schema";
import { useI18n } from "@/lib/i18n";
import { DenseOfferRow, termLang } from "@/components/search-terminal";

interface FlightCardProps {
  flight: FlightOffer;
  simplified?: boolean;
}

export function FlightCard({ flight }: FlightCardProps) {
  const { language } = useI18n();
  const lang = termLang(language);
  const [expanded, setExpanded] = useState(false);
  const [compare, setCompare] = useState(false);
  const locale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";
  const formatPrice = (amount: number) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: flight.currency || "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  return (
    <DenseOfferRow
      offer={flight}
      lang={lang}
      formatPrice={formatPrice}
      compareChecked={compare}
      onToggleCompare={() => setCompare((v) => !v)}
      expanded={expanded}
      onToggleExpand={() => setExpanded((v) => !v)}
    />
  );
}

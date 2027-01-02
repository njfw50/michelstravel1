// Ingressos Universal Orlando — base própria da Michel's Travel.
// Fonte de preço: fornecedor parceiro (plataforma do presidente). O site NUNCA busca
// preço fora: lê a nossa base (universal_ticket_prices no banco, com
// seed versionado server/data/universal-tickets-seed.json), atualizada
// por recotação verificada no fornecedor parceiro (script/universal-tickets-update.mjs).
// Ingressos DATADOS: preço vale para a data de início gravada na base.
// Fail-closed: verifiedAt >36h (ou sem hora) esconde o preço.
// Manifesto por item (22/dez/2026): sem manifesto válido (fonte/
// data/hash conferindo com id+data+preço), o preço também some.
import {
  isPriceManifestValid,
  universalManifestSubject,
  type PriceManifest,
} from "./priceManifest";

export const UNIVERSAL_TICKET_FRESHNESS_HOURS = 36;

export type UniversalParkId = "usf" | "ioa" | "epic" | "volcano";
export type UniversalCategory = "ticket" | "express";
export type UniversalAudience = "adult" | "child" | "traveler";

export interface UniversalTicketOption {
  id: string;
  category: UniversalCategory;
  days: number;
  type: string;
  parks: UniversalParkId[];
  audience: UniversalAudience;
  name: { pt: string; en: string; es: string };
  startDate: string;
  validFrom: string;
  validUntil: string;
}

export interface UniversalTicketPrice extends UniversalTicketOption {
  priceAmount: number | null;
  currency: string;
  taxesIncluded: boolean | null;
  source: string;
  verifiedAt: string | null;
  conditions: string | null;
  manifest?: PriceManifest | null;
  fresh: boolean;
}

// Estrutura real do fornecedor parceiro levantada 15/dez/2026: 15 combinações de
// ingresso (adulto 10+ / criança 3-9) + 12 Express (por viajante,
// sem admissão). Volcano Bay fechado 26/out/2026–01/abr/2027: nenhuma
// combinação de jan/2027 inclui. Sem preço aqui: preço vive na base.
export const UNIVERSAL_TICKET_CATALOG: UniversalTicketOption[] = [
  {
    "id": "uor-1d-1park-base-adult",
    "category": "ticket",
    "days": 1,
    "type": "base",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "adult",
    "name": {
      "en": "1-Day 1-Park Base",
      "pt": "1 dia · 1 parque (Studios ou Islands)",
      "es": "1 día · 1 parque (Studios o Islands)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-1d-1park-base-child",
    "category": "ticket",
    "days": 1,
    "type": "base",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "child",
    "name": {
      "en": "1-Day 1-Park Base",
      "pt": "1 dia · 1 parque (Studios ou Islands)",
      "es": "1 día · 1 parque (Studios o Islands)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-1d-epic-adult",
    "category": "ticket",
    "days": 1,
    "type": "epic",
    "parks": [
      "epic"
    ],
    "audience": "adult",
    "name": {
      "en": "1-Day Epic Universe",
      "pt": "1 dia · Epic Universe",
      "es": "1 día · Epic Universe"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-1d-epic-child",
    "category": "ticket",
    "days": 1,
    "type": "epic",
    "parks": [
      "epic"
    ],
    "audience": "child",
    "name": {
      "en": "1-Day Epic Universe",
      "pt": "1 dia · Epic Universe",
      "es": "1 día · Epic Universe"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-1d-2park-p2p-adult",
    "category": "ticket",
    "days": 1,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "adult",
    "name": {
      "en": "1-Day 2-Park Park-to-Park",
      "pt": "1 dia · 2 parques Park-to-Park",
      "es": "1 día · 2 parques Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-1d-2park-p2p-child",
    "category": "ticket",
    "days": 1,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "child",
    "name": {
      "en": "1-Day 2-Park Park-to-Park",
      "pt": "1 dia · 2 parques Park-to-Park",
      "es": "1 día · 2 parques Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-2d-2park-base-adult",
    "category": "ticket",
    "days": 2,
    "type": "base",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "adult",
    "name": {
      "en": "2-Day 2-Park Base",
      "pt": "2 dias · 2 parques Base (um parque por dia)",
      "es": "2 días · 2 parques Base (un parque por día)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-18",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-2d-2park-base-child",
    "category": "ticket",
    "days": 2,
    "type": "base",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "child",
    "name": {
      "en": "2-Day 2-Park Base",
      "pt": "2 dias · 2 parques Base (um parque por dia)",
      "es": "2 días · 2 parques Base (un parque por día)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-18",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-1d-base-1d-epic-adult",
    "category": "ticket",
    "days": 2,
    "type": "base-epic",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "adult",
    "name": {
      "en": "2-Day: 1-Day Base + 1-Day Epic",
      "pt": "2 dias: 1 dia Base + 1 dia Epic (dias separados)",
      "es": "2 días: 1 día Base + 1 día Epic (días separados)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-18",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-1d-base-1d-epic-child",
    "category": "ticket",
    "days": 2,
    "type": "base-epic",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "child",
    "name": {
      "en": "2-Day: 1-Day Base + 1-Day Epic",
      "pt": "2 dias: 1 dia Base + 1 dia Epic (dias separados)",
      "es": "2 días: 1 día Base + 1 día Epic (días separados)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-18",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-2d-2park-p2p-adult",
    "category": "ticket",
    "days": 2,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "adult",
    "name": {
      "en": "2-Day 2-Park Park-to-Park",
      "pt": "2 dias · 2 parques Park-to-Park",
      "es": "2 días · 2 parques Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-18",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-2d-2park-p2p-child",
    "category": "ticket",
    "days": 2,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "child",
    "name": {
      "en": "2-Day 2-Park Park-to-Park",
      "pt": "2 dias · 2 parques Park-to-Park",
      "es": "2 días · 2 parques Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-18",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-3d-one-per-park-promo-adult",
    "category": "ticket",
    "days": 3,
    "type": "promo",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "adult",
    "name": {
      "en": "3-Day One Day Per Park Promo",
      "pt": "3 dias · um dia por parque (Promo)",
      "es": "3 días · un día por parque (Promo)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-21",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-3d-one-per-park-promo-child",
    "category": "ticket",
    "days": 3,
    "type": "promo",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "child",
    "name": {
      "en": "3-Day One Day Per Park Promo",
      "pt": "3 dias · um dia por parque (Promo)",
      "es": "3 días · un día por parque (Promo)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-21",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-1d-p2p-1d-epic-adult",
    "category": "ticket",
    "days": 2,
    "type": "p2p-epic",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "adult",
    "name": {
      "en": "2-Day: 1-Day Park-to-Park + 1-Day Epic",
      "pt": "2 dias: 1 dia Park-to-Park + 1 dia Epic",
      "es": "2 días: 1 día Park-to-Park + 1 día Epic"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-18",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-1d-p2p-1d-epic-child",
    "category": "ticket",
    "days": 2,
    "type": "p2p-epic",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "child",
    "name": {
      "en": "2-Day: 1-Day Park-to-Park + 1-Day Epic",
      "pt": "2 dias: 1 dia Park-to-Park + 1 dia Epic",
      "es": "2 días: 1 día Park-to-Park + 1 día Epic"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-18",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-3d-2d-p2p-1d-epic-promo-adult",
    "category": "ticket",
    "days": 3,
    "type": "promo",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "adult",
    "name": {
      "en": "3-Day: 2-Day Park-to-Park + 1-Day Epic Promo",
      "pt": "3 dias: 2 dias Park-to-Park + 1 dia Epic (Promo)",
      "es": "3 días: 2 días Park-to-Park + 1 día Epic (Promo)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-21",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-3d-2d-p2p-1d-epic-promo-child",
    "category": "ticket",
    "days": 3,
    "type": "promo",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "child",
    "name": {
      "en": "3-Day: 2-Day Park-to-Park + 1-Day Epic Promo",
      "pt": "3 dias: 2 dias Park-to-Park + 1 dia Epic (Promo)",
      "es": "3 días: 2 días Park-to-Park + 1 día Epic (Promo)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-21",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-3d-base-adult",
    "category": "ticket",
    "days": 3,
    "type": "base",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "adult",
    "name": {
      "en": "3-Day Base",
      "pt": "3 dias Base (um parque por dia)",
      "es": "3 días Base (un parque por día)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-19",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-3d-base-child",
    "category": "ticket",
    "days": 3,
    "type": "base",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "child",
    "name": {
      "en": "3-Day Base",
      "pt": "3 dias Base (um parque por dia)",
      "es": "3 días Base (un parque por día)"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-19",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-3d-p2p-adult",
    "category": "ticket",
    "days": 3,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "adult",
    "name": {
      "en": "3-Day Park-to-Park",
      "pt": "3 dias Park-to-Park",
      "es": "3 días Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-19",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-3d-p2p-child",
    "category": "ticket",
    "days": 3,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "child",
    "name": {
      "en": "3-Day Park-to-Park",
      "pt": "3 dias Park-to-Park",
      "es": "3 días Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-19",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-4d-p2p-adult",
    "category": "ticket",
    "days": 4,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "adult",
    "name": {
      "en": "4-Day Park-to-Park",
      "pt": "4 dias Park-to-Park",
      "es": "4 días Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-20",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-4d-p2p-child",
    "category": "ticket",
    "days": 4,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "child",
    "name": {
      "en": "4-Day Park-to-Park",
      "pt": "4 dias Park-to-Park",
      "es": "4 días Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-20",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-5d-p2p-adult",
    "category": "ticket",
    "days": 5,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "adult",
    "name": {
      "en": "5-Day Park-to-Park",
      "pt": "5 dias Park-to-Park",
      "es": "5 días Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-21",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-5d-p2p-child",
    "category": "ticket",
    "days": 5,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "child",
    "name": {
      "en": "5-Day Park-to-Park",
      "pt": "5 dias Park-to-Park",
      "es": "5 días Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-21",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-6d-p2p-adult",
    "category": "ticket",
    "days": 6,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "adult",
    "name": {
      "en": "6-Day Park-to-Park",
      "pt": "6 dias Park-to-Park",
      "es": "6 días Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-22",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-6d-p2p-child",
    "category": "ticket",
    "days": 6,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "child",
    "name": {
      "en": "6-Day Park-to-Park",
      "pt": "6 dias Park-to-Park",
      "es": "6 días Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-22",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-7d-p2p-adult",
    "category": "ticket",
    "days": 7,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "adult",
    "name": {
      "en": "7-Day Park-to-Park",
      "pt": "7 dias Park-to-Park",
      "es": "7 días Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-23",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-7d-p2p-child",
    "category": "ticket",
    "days": 7,
    "type": "park-to-park",
    "parks": [
      "usf",
      "ioa",
      "epic"
    ],
    "audience": "child",
    "name": {
      "en": "7-Day Park-to-Park",
      "pt": "7 dias Park-to-Park",
      "es": "7 días Park-to-Park"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-23",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-1d-studios",
    "category": "express",
    "days": 1,
    "type": "express",
    "parks": [
      "usf"
    ],
    "audience": "traveler",
    "name": {
      "en": "Express Pass — Universal Studios",
      "pt": "Express · Universal Studios",
      "es": "Express · Universal Studios"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-1d-islands",
    "category": "express",
    "days": 1,
    "type": "express",
    "parks": [
      "ioa"
    ],
    "audience": "traveler",
    "name": {
      "en": "Express Pass — Islands of Adventure",
      "pt": "Express · Islands of Adventure",
      "es": "Express · Islands of Adventure"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-1d-2park",
    "category": "express",
    "days": 1,
    "type": "express",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "traveler",
    "name": {
      "en": "Express Pass — 2-Park",
      "pt": "Express · 2 parques",
      "es": "Express · 2 parques"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-1d-studios-unlimited",
    "category": "express",
    "days": 1,
    "type": "express-unlimited",
    "parks": [
      "usf"
    ],
    "audience": "traveler",
    "name": {
      "en": "Express Unlimited — Universal Studios",
      "pt": "Express Unlimited · Universal Studios",
      "es": "Express Unlimited · Universal Studios"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-1d-islands-unlimited",
    "category": "express",
    "days": 1,
    "type": "express-unlimited",
    "parks": [
      "ioa"
    ],
    "audience": "traveler",
    "name": {
      "en": "Express Unlimited — Islands of Adventure",
      "pt": "Express Unlimited · Islands of Adventure",
      "es": "Express Unlimited · Islands of Adventure"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-1d-2park-unlimited",
    "category": "express",
    "days": 1,
    "type": "express-unlimited",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "traveler",
    "name": {
      "en": "Express Unlimited — 2-Park",
      "pt": "Express Unlimited · 2 parques",
      "es": "Express Unlimited · 2 parques"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-1d-epic",
    "category": "express",
    "days": 1,
    "type": "express",
    "parks": [
      "epic"
    ],
    "audience": "traveler",
    "name": {
      "en": "Express Pass — Epic Universe",
      "pt": "Express · Epic Universe",
      "es": "Express · Epic Universe"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-2d",
    "category": "express",
    "days": 2,
    "type": "express",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "traveler",
    "name": {
      "en": "2-Day Express Pass",
      "pt": "Express · 2 dias",
      "es": "Express · 2 días"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-2d-2park-unlimited",
    "category": "express",
    "days": 2,
    "type": "express-unlimited",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "traveler",
    "name": {
      "en": "2-Day 2-Park Express Unlimited",
      "pt": "Express Unlimited · 2 dias, 2 parques",
      "es": "Express Unlimited · 2 días, 2 parques"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-3d",
    "category": "express",
    "days": 3,
    "type": "express",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "traveler",
    "name": {
      "en": "3-Day Express Pass",
      "pt": "Express · 3 dias",
      "es": "Express · 3 días"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-4d",
    "category": "express",
    "days": 4,
    "type": "express",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "traveler",
    "name": {
      "en": "4-Day Express Pass",
      "pt": "Express · 4 dias",
      "es": "Express · 4 días"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  },
  {
    "id": "uor-exp-5d",
    "category": "express",
    "days": 5,
    "type": "express",
    "parks": [
      "usf",
      "ioa"
    ],
    "audience": "traveler",
    "name": {
      "en": "5-Day Express Pass",
      "pt": "Express · 5 dias",
      "es": "Express · 5 días"
    },
    "validFrom": "2027-01-15",
    "validUntil": "2027-01-15",
    "startDate": "2027-01-15"
  }
];

export function isFreshVerifiedAt(verifiedAt: string | null, now = new Date()): boolean {
  if (!verifiedAt || !verifiedAt.includes("T")) return false;
  const t = Date.parse(verifiedAt);
  if (Number.isNaN(t)) return false;
  return now.getTime() - t <= UNIVERSAL_TICKET_FRESHNESS_HOURS * 3600_000;
}

export function withFreshness(
  row: Omit<UniversalTicketPrice, "fresh">,
  now = new Date(),
): UniversalTicketPrice {
  const fresh =
    row.priceAmount != null &&
    isFreshVerifiedAt(row.verifiedAt, now) &&
    isPriceManifestValid(
      row.manifest,
      {
        subject: universalManifestSubject(row),
        price: row.priceAmount,
        currency: row.currency,
      },
      now,
    );
  return { ...row, priceAmount: fresh ? row.priceAmount : null, fresh };
}

export function catalogWithoutPrices(): UniversalTicketPrice[] {
  return UNIVERSAL_TICKET_CATALOG.map((o) =>
    withFreshness({
      ...o,
      priceAmount: null,
      currency: "USD",
      taxesIncluded: null,
      source: "Michel's Travel",
      verifiedAt: null,
      conditions: null,
      manifest: null,
    }),
  );
}

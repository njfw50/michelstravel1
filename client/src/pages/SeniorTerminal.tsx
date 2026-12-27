import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Phone, Plane, Calendar, CheckCircle2, Mic, ArrowRight, User, MapPin, Volume2, VolumeX, MessageCircle, PanelLeft, PanelRight, Sparkles } from "lucide-react";
import { interpretSeniorText, plainConfirmation, type SeniorProposal } from "@/lib/senior-dynamic-ai";
import {
  extractSeniorTrip, extractAssistNeeds, tripSummary, nextMissingQuestion,
  separateTicketWarning, assistanceHonestNote, spellName, nameHasAccent, accentWarning,
  supervisionStages, SUPERVISION_LABELS, plainCompareOffers, connectionExplainer,
  simplifyStep, beforeFlightChecklist, MONTH_LABEL,
  type SeniorTrip, type SupervisionStage,
} from "@/lib/senior-assist";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { useLocation, Link } from "wouter";
import PaymentForm from "@/components/PaymentForm";
import { saveBookingProof } from "@/lib/booking-proof";
import FlightBaggageHighlights from "@/components/FlightBaggageHighlights";
import { useDebounce } from "@/hooks/use-debounce";
import SeniorCardImage from "@/components/SeniorCardImage";
import { useI18n } from "@/lib/i18n";
import { speakNaturally, stopNaturalSpeech, checkVoiceAvailable, type VoiceLang, type VoiceStatus } from "@/lib/senior-voice";
import { formatFlightDate, formatFlightDateOnly, formatFlightTime, formatIsoDuration } from "@/lib/senior-flight";
import { AGENCY_WHATSAPP_DISPLAY, buildWhatsAppHref, buildWhatsAppMessage } from "@/lib/contact";
import {
  searchLocalAirports,
  resolveSpokenAirports,
  resolveAirportCode,
  PlaceSuggestion,
} from "@/lib/airports";

type FlowStep = "greeting" | "ask_class" | "ask_passengers" | "ask_origin" | "destination" | "dates" | "ask_return_intention" | "return_date" | "ask_multi_intention" | "searching" | "search_error" | "offer" | "collect_details" | "checkout";

type Leg = { originQuery: string; originIata: string; destQuery: string; destIata: string; travelDate: string };

type Lang = "pt" | "en" | "es";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const T: Record<Lang, Record<string, any>> = {
  pt: {
    langLabel: "Idioma",
    enterPhone: "Telefone de Contato:",
    phoneHint: "Exemplos: +1 (EUA), +55 (Brasil), +351 (Portugal)",
    phonePlaceholder: "+1 (555) 555-5555",
    enter: "Entrar & Iniciar Processo",
    routeReady: "O seu terminal de alta performance está pronto.",
    routeDesc: "Vamos iniciar a sua busca agora mesmo. O seu conforto e agilidade são nossa prioridade.",
    startBuy: "Iniciar Busca",
    chooseClass: "Qual o tipo de conforto e classe para esta viagem?",
    economy: "Econômica", premiumEconomy: "Premium Economy", business: "Executiva", first: "Primeira Classe",
    fromCity: "De qual cidade você vai sair?",
    fromCityN: (n: number) => `E de qual cidade você vai sair agora, no trecho ${n}?`,
    cityHint: "Digite o nome da cidade ou aeroporto abaixo:",
    originPH: "Ex: Nova York, Londres...",
    toCity: "Para onde você deseja viajar?",
    toCityN: (n: number) => `E do trecho ${n}, para que cidade você vai voar?`,
    destPH: "Ex: Lisboa, São Paulo...",
    dateIda: "Qual a data da viagem (Ida)?",
    calendarBtn: "Escolher no calendário",
    dateHint: "Digite dia, mês e ano — ou toque no calendário.",
    dateInvalid: "Data inválida — confira dia, mês e ano.",
    dateN: (n: number) => `Qual a data do Trecho ${n}?`,
    continue: "Continuar",
    back: "Voltar",
    stepOf: (n: number) => `Passo ${n} de 13`,
    wantReturn: "Você deseja incluir uma passagem de VOLTA (Retorno) também?",
    yesReturn: "Sim, adicionar volta",
    noReturn: "Não, viajo apenas ida",
    returnDate: "Qual será a data da sua VOLTA?",
    multiQ: (dest: string) => `Você vai aproveitar para visitar alguma outra cidade DEPOIS de ${dest}?`,
    yesMulti: "Sim, vou para outra cidade",
    noMulti: "Não, minha viagem encerra aqui",
    yourName: "Identificação do Passageiro:",
    firstName: "Primeiro Nome", lastName: "Sobrenome", contactEmail: "Email para Contato", male: "Masculino", female: "Feminino",
    yourDob: "Data de Nascimento:",
    day: "Dia", month: "Mês", year: "Ano",
    search: "Pesquisar Passagens",
    searching: "Buscando as melhores rotas para as suas datas...",
    searchDesc: "Estamos analisando a disponibilidade global para você. Não saia desta tela.",
    chooseOutbound: "Escolha o seu voo de IDA:",
    chooseReturn: "Ida Garantida! Agora escolha a VOLTA:",
    chooseFlight: "Escolha o voo de sua preferência:",
    selectGo: "Selecionar Ida", buyFlight: "🛒 Comprar este Voo",
    moreFlights: (n: number) => `Ver mais opções (Mais ${n} voos disponíveis)`,
    backOptions: "Voltar para opções anteriores",
    confirmCheck: "Confira antes de continuar",
    confirmYes: "Sim, continuar",
    confirmNo: "Não, corrigir",
    confirmOrigin: (city: string) => `Você vai sair de ${city}, certo?`,
    confirmDest: (city: string) => `Você vai para ${city}, certo?`,
    confirmDate: (date: string) => `Sua ida é dia ${date}, certo?`,
    confirmDateLeg: (date: string, city: string) => `O trecho para ${city} é dia ${date}, certo?`,
    confirmReturnDate: (date: string) => `Sua volta é dia ${date}, certo?`,
    confirmPassengers: (total: number, a: number, c: number, i: number) => {
      const parts: string[] = [];
      if (a > 0) parts.push(`${a} ${a === 1 ? "adulto" : "adultos"}`);
      if (c > 0) parts.push(`${c} ${c === 1 ? "criança" : "crianças"}`);
      if (i > 0) parts.push(`${i} ${i === 1 ? "bebê" : "bebês"}`);
      return `${total === 1 ? "É 1 viajante" : `São ${total} viajantes`}: ${parts.join(", ")}, certo?`;
    },
    howMany: "Com quantas pessoas você vai viajar?",
    adults: "Viajantes Adultos",
    adultsDesc: "(Acima de 12 anos)",
    children: "Crianças",
    childrenDesc: "(De 2 a 11 anos)",
    infants: "Bebês",
    infantsDesc: "(Até 2 anos no colo)",
    cardData: "Pagamento Seguro",
    speak: "Falar em Áudio com Agente",
    exit: "Sair",
    talkHuman: "Falar com uma pessoa",
    footerContact: "Atendimento humano no WhatsApp",
    airline: "Companhia Aérea", price: "Preço Final (Taxas inclusas)", roundPriceNote: "*Preço total do pacote (Ida e Volta)",
    outboundDone: "Sua Seleção de Ida (Concluída)", outboundOpts: "Opções de Ida", returnOpts: "Opções de Volta",
    estTotal: "Preço Total Estimado do Pacote", flyingWith: "Voando com",
    direct: "Voo Direto", stop1: (c: string) => `1 Parada em ${c}`, stops: (n: number) => `${n} Paradas`,
    originFallback: "Origem", destFallback: "Destino",
    speakLabel: "Falar", speakAgent: "em Áudio",
    // voice
    v_welcome: "Bem-vindo. Vamos encontrar os melhores voos para você sem burocracia.",
    v_askClass: "Em qual classe você prefere voar?",
    v_askPassengers: "Com quantas pessoas você vai viajar?",
    v_fromCity: "De qual cidade você vai sair?",
    v_toCity: "E para qual cidade você quer viajar?",
    v_toLegCity: (city: string) => `Trecho ${city}: Para qual cidade você quer ir?`,
    v_askDate: "Qual é a data da sua viagem?",
    v_askDateLeg: (city: string) => `E qual é a data deste trecho para ${city}?`,
    v_askReturn: "Deseja adicionar uma passagem de Volta?",
    v_askMulti: "Planeja visitar outra cidade antes de terminar a viagem?",
    v_yesReturn: "Excelente. Selecione a data da sua volta no calendário.",
    v_noReturn: "Entendido, apenas ida.",
    v_askName: "Voo selecionado! Agora, informe seu nome e telefone para finalizarmos a reserva.",
    v_askDob: "Maravilha. E me diga também a sua data de nascimento.",
    v_searching: "Nossa inteligência está procurando os melhores voos para você. Aguarde um momento.",
    v_foundFlights: "Encontramos excelentes voos. Escolha o seu preferido.",
    v_foundRT: "Encontramos excelentes opções. Primeiro, escolha o voo de ida.",
    v_noFlights: "Não encontrei voos disponíveis para essa data e rota. Quer tentar outra data ou aeroporto?",
    v_providerError: "Não consegui consultar as tarifas agora. Tente de novo em instantes ou fale com a gente no WhatsApp (862) 350-1161.",
    v_invalidQuery: "Preciso confirmar o aeroporto exato de saída e chegada antes de buscar os voos.",
    retrySearchBtn: "Tentar buscar novamente",
    v_selectReturn: "Excelente. Agora escolha o seu voo de volta.",
    v_payment: "Conectando ao sistema de pagamento seguro.",
    v_cardReady: "Pronto. Agora insira os dados do cartão para concluir.",
    v_success: "Compra confirmada! Boa viagem.",
    v_cardError: "Erro na validação do pagamento. Por favor, verifique os dados.",
    v_multiNext: (dest: string) => `Perfeito. Partindo de ${dest}, para onde você quer ir depois?`,
    v_routeReady: "Rota pronta. Vamos buscar os voos.",
    v_nameNext: "Maravilha. Por favor, informe sua data de nascimento.",
    support: "Suporte", privacy: "Privacidade", terms: "Termos",
    voiceOn: "Voz ligada", voiceOff: "Voz desligada", voiceSlow: "Fala lenta", voiceNormal: "Fala normal",
    voiceUnavailable: "A voz não está disponível neste navegador. Continue pelo texto — está tudo escrito na tela.",
    voiceNoLang: "Não há voz instalada neste aparelho para este idioma. Continue pelo texto.",
    listenAgain: "Ouvir de novo",
    voiceFallbackHelp: "Tudo funciona por texto: toque nas opções grandes abaixo. Se preferir, fale com uma pessoa no WhatsApp.",
    voiceNotSupported: "Voz não disponível",
    toastOops: "Ops!",
    toastSuccessTitle: "Compra Confirmada!",
    toastSuccessDesc: "Reserva aprovada.",
    toastCardTitle: "Erro no Cartão",
    toastBookError: "Erro na reserva"
  },
  en: {
    langLabel: "Language",
    enterPhone: "Contact Phone:",
    phoneHint: "Examples: +1 (USA), +55 (Brazil), +351 (Portugal)",
    phonePlaceholder: "+1 (555) 555-5555",
    enter: "Enter & Start",
    routeReady: "Your high-performance terminal is ready.",
    routeDesc: "Let's start your search now. Your comfort and speed are our priority.",
    startBuy: "Start Search",
    chooseClass: "What comfort class would you like?",
    economy: "Economy", premiumEconomy: "Premium Economy", business: "Business", first: "First Class",
    fromCity: "Departure City:",
    fromCityN: (n: number) => `Which city for leg ${n}?`,
    cityHint: "Type city or airport name:",
    originPH: "Ex: New York, London...",
    toCity: "Where are you traveling to?",
    toCityN: (n: number) => `Leg ${n}: Which city for your flight?`,
    destPH: "Ex: Lisbon, São Paulo...",
    dateIda: "Departure Date:",
    calendarBtn: "Choose on the calendar",
    dateHint: "Type day, month and year — or tap the calendar.",
    dateInvalid: "Invalid date — check day, month and year.",
    dateN: (n: number) => `Date for Leg ${n}?`,
    continue: "Continue",
    back: "Back",
    stepOf: (n: number) => `Step ${n} of 13`,
    wantReturn: "Add a RETURN ticket?",
    yesReturn: "Yes, add return",
    noReturn: "No, one-way only",
    returnDate: "Return Date:",
    multiQ: (dest: string) => `Traveling elsewhere AFTER ${dest}?`,
    yesMulti: "Yes, visit another city",
    noMulti: "No, ends here",
    yourName: "Passenger ID:",
    firstName: "First Name", lastName: "Last Name", contactEmail: "Contact Email", male: "Male", female: "Female",
    yourDob: "Birth Date:",
    day: "Day", month: "Month", year: "Year",
    search: "Search Flights",
    searching: "Searching global routes...",
    searchDesc: "Validating global availability. Please stay on this screen.",
    chooseOutbound: "Choose OUTBOUND flight:",
    chooseReturn: "Outbound confirmed! Choose RETURN:",
    chooseFlight: "Choose preferred flight:",
    selectGo: "Select Outbound", buyFlight: "🛒 Purchase this Flight",
    moreFlights: (n: number) => `More options (${n} available)`,
    backOptions: "Back",
    confirmCheck: "Check before continuing",
    confirmYes: "Yes, continue",
    confirmNo: "No, change it",
    confirmOrigin: (city: string) => `You are leaving from ${city}, right?`,
    confirmDest: (city: string) => `You are traveling to ${city}, right?`,
    confirmDate: (date: string) => `Your outbound flight is on ${date}, right?`,
    confirmDateLeg: (date: string, city: string) => `The leg to ${city} is on ${date}, right?`,
    confirmReturnDate: (date: string) => `Your return flight is on ${date}, right?`,
    confirmPassengers: (total: number, a: number, c: number, i: number) => {
      const parts: string[] = [];
      if (a > 0) parts.push(`${a} ${a === 1 ? "adult" : "adults"}`);
      if (c > 0) parts.push(`${c} ${c === 1 ? "child" : "children"}`);
      if (i > 0) parts.push(`${i} ${i === 1 ? "infant" : "infants"}`);
      return `${total === 1 ? "1 traveler" : `${total} travelers`}: ${parts.join(", ")}, right?`;
    },
    cardData: "Secure Payment",
    howMany: "How many people are traveling?",
    adults: "Adult Travelers",
    adultsDesc: "(12+ years)",
    children: "Children",
    childrenDesc: "(2 to 11 years)",
    infants: "Infants",
    infantsDesc: "(Under 2 years, on lap)",
    speak: "Voice Agent",
    exit: "Exit",
    talkHuman: "Talk to a person",
    footerContact: "Human help on WhatsApp",
    airline: "Airline", price: "Final Price", roundPriceNote: "*Total package price",
    outboundDone: "Outbound Selected", outboundOpts: "Outbound Options", returnOpts: "Return Options",
    estTotal: "Estimated Total", flyingWith: "Flying with",
    direct: "Direct", stop1: (c: string) => `1 Stop in ${c}`, stops: (n: number) => `${n} Stops`,
    originFallback: "Origin", destFallback: "Destination",
    speakLabel: "Speak", speakAgent: "Agent",
    v_welcome: "Welcome. Let's find your flights without bureaucracy.",
    v_askClass: "Which cabin class?",
    v_askPassengers: "How many people are traveling with you?",
    v_fromCity: "Departure city?",
    v_toCity: "Destination city?",
    v_toLegCity: (city: string) => `Leg to ${city}: Destination?`,
    v_askDate: "Travel date?",
    v_askDateLeg: (city: string) => `Date for leg to ${city}?`,
    v_askReturn: "Add a return ticket?",
    v_askMulti: "Visit another city?",
    v_yesReturn: "Select return date on calendar.",
    v_noReturn: "One-way only.",
    v_askName: "Flight selected! Please enter your name and phone to finish.",
    v_askDob: "Please provide your birth date.",
    v_searching: "Searching the best flights for you now. Please wait.",
    v_foundFlights: "Found great options. Choose your favorite.",
    v_foundRT: "Great options. Choose your outbound flight first.",
    v_noFlights: "I didn't find any available flights for that route and date. Would you like to try another date or airport?",
    v_providerError: "I couldn't check flight fares right now. Please try again in a moment or message us on WhatsApp at (862) 350-1161.",
    v_invalidQuery: "I need to confirm the exact departure and arrival airport before searching for flights.",
    retrySearchBtn: "Try searching again",
    v_selectReturn: "Excellent. Choose your return flight.",
    v_payment: "Connecting to secure payment.",
    v_cardReady: "Enter card details to finish.",
    v_success: "Purchase confirmed! Safe travels.",
    v_cardError: "Payment error. Check details.",
    v_multiNext: (dest: string) => `From ${dest}, where next?`,
    v_routeReady: "Ready. Searching flights.",
    v_nameNext: "Please enter your birth date.",
    support: "Support", privacy: "Privacy", terms: "Terms",
    voiceOn: "Voice on", voiceOff: "Voice off", voiceSlow: "Slow speech", voiceNormal: "Normal speech",
    voiceUnavailable: "Voice is not available in this browser. Keep going by text — everything is written on the screen.",
    voiceNoLang: "No voice installed on this device for this language. Keep going by text.",
    listenAgain: "Hear again",
    voiceFallbackHelp: "Everything works by text: tap the big options below. Or talk to a person on WhatsApp.",
    voiceNotSupported: "Voice not available",
    toastOops: "Oops!",
    toastSuccessTitle: "Purchase confirmed!",
    toastSuccessDesc: "Booking approved.",
    toastCardTitle: "Card error",
    toastBookError: "Booking error"
  },
  es: {
    langLabel: "Idioma",
    enterPhone: "Teléfono de Contacto:",
    phoneHint: "Ej: +1 (EE.UU.), +55 (Brasil)",
    phonePlaceholder: "+1 (555) 555-5555",
    enter: "Entrar",
    routeReady: "Su terminal de alta performance está listo.",
    routeDesc: "Buscaremos sus vuelos ahora mismo. Su confort es prioridad.",
    startBuy: "Iniciar Búsqueda",
    chooseClass: "¿Qué tipo de confort prefiere?",
    economy: "Económica", premiumEconomy: "Premium Economy", business: "Ejecutiva", first: "Primera Clase",
    fromCity: "¿De qué ciudad parte?",
    fromCityN: (n: number) => `¿De qué ciudad en tramo ${n}?`,
    cityHint: "Escriba la ciudad o aeropuerto:",
    originPH: "Ej: Madrid, Miami...",
    toCity: "¿A dónde desea viajar?",
    toCityN: (n: number) => `Tramo ${n}: ¿A qué ciudad vuela?`,
    destPH: "Ej: Lisboa, S. Paulo...",
    dateIda: "Fecha de Ida:",
    calendarBtn: "Elegir en el calendario",
    dateHint: "Escriba día, mes y año — o toque el calendario.",
    dateInvalid: "Fecha inválida — revise día, mes y año.",
    dateN: (n: number) => `Fecha Tramo ${n}?`,
    continue: "Continuar",
    back: "Volver",
    stepOf: (n: number) => `Paso ${n} de 13`,
    wantReturn: "¿Añadir VUELTA?",
    yesReturn: "Sí, añadir vuelta",
    noReturn: "No, solo ida",
    returnDate: "Fecha de Regreso:",
    multiQ: (dest: string) => `¿Visita otra ciudad DESPUÉS de ${dest}?`,
    yesMulti: "Sí, otra ciudad",
    noMulti: "No, termina aquí",
    yourName: "Identificación:",
    firstName: "Nombre", lastName: "Apellido", contactEmail: "Correo de Contacto", male: "Masculino", female: "Femenino",
    yourDob: "Fecha de Nacimiento:",
    day: "Día", month: "Mes", year: "Año",
    search: "Buscar Vuelos",
    searching: "Buscando rutas globales...",
    searchDesc: "Validando disponibilidad. No salga de esta pantalla.",
    chooseOutbound: "Elija vuelo de IDA:",
    chooseReturn: "¡Ida confirmada! Elija REGRESO:",
    chooseFlight: "Elija su preferencia:",
    selectGo: "Seleccionar Ida", buyFlight: "🛒 Comprar este Vuelo",
    moreFlights: (n: number) => `Ver más (${n} disponibles)`,
    backOptions: "Volver",
    confirmCheck: "Revise antes de continuar",
    confirmYes: "Sí, continuar",
    confirmNo: "No, corregir",
    confirmOrigin: (city: string) => `¿Sale de ${city}, correcto?`,
    confirmDest: (city: string) => `¿Viaja a ${city}, correcto?`,
    confirmDate: (date: string) => `¿Su ida es el ${date}, correcto?`,
    confirmDateLeg: (date: string, city: string) => `¿El tramo a ${city} es el ${date}, correcto?`,
    confirmReturnDate: (date: string) => `¿Su vuelta es el ${date}, correcto?`,
    confirmPassengers: (total: number, a: number, c: number, i: number) => {
      const parts: string[] = [];
      if (a > 0) parts.push(`${a} ${a === 1 ? "adulto" : "adultos"}`);
      if (c > 0) parts.push(`${c} ${c === 1 ? "niño" : "niños"}`);
      if (i > 0) parts.push(`${i} ${i === 1 ? "bebé" : "bebés"}`);
      return `${total === 1 ? "Es 1 viajero" : `Son ${total} viajeros`}: ${parts.join(", ")}, ¿correcto?`;
    },
    cardData: "Pago Seguro",
    howMany: "¿Con cuántas personas viajará?",
    adults: "Viajeros Adultos",
    adultsDesc: "(Más de 12 años)",
    children: "Niños",
    childrenDesc: "(De 2 a 11 años)",
    infants: "Bebés",
    infantsDesc: "(Hasta 2 años, en el regazo)",
    speak: "Voz",
    exit: "Salir",
    talkHuman: "Hablar con una persona",
    footerContact: "Ayuda humana por WhatsApp",
    airline: "Aerolínea", price: "Precio Final", roundPriceNote: "*Precio total paquete",
    outboundDone: "Ida Seleccionada", outboundOpts: "Opciones Ida", returnOpts: "Opciones Vuelta",
    estTotal: "Total Estimado", flyingWith: "Volando con",
    direct: "Directo", stop1: (c: string) => `1 Escala en ${c}`, stops: (n: number) => `${n} Escalas`,
    originFallback: "Origen", destFallback: "Destino",
    speakLabel: "Hablar", speakAgent: "Agente",
    v_welcome: "Bienvenido. Encontraremos sus vuelos sin burocracia.",
    v_askClass: "¿En qué clase prefiere volar?",
    v_askPassengers: "¿Con cuántas personas viajará?",
    v_fromCity: "¿De qué ciudad parte?",
    v_toCity: "¿A qué ciudad viaja?",
    v_toLegCity: (city: string) => `Tramo ${city}: ¿A dónde quiere ir?`,
    v_askDate: "¿Fecha de viaje?",
    v_askDateLeg: (city: string) => `¿Fecha tramo ${city}?`,
    v_askReturn: "¿Añadir vuelta?",
    v_askMulti: "¿Visita otra ciudad?",
    v_yesReturn: "Elija la fecha de vuelta.",
    v_noReturn: "Solo ida.",
    v_askName: "¡Vuelo elegido! Ingrese su nombre y teléfono para finalizar.",
    v_askDob: "Ingrese su fecha de nacimiento.",
    v_searching: "Buscando los mejores vuelos. Espere.",
    v_foundFlights: "Encontramos vuelos excelentes.",
    v_foundRT: "Elija primero su vuelo de ida.",
    v_noFlights: "No encontré vuelos disponibles para esa ruta y fecha. ¿Quieres probar con otra fecha o aeropuerto?",
    v_providerError: "No pude consultar las tarifas en este momento. Inténtalo de nuevo en unos instantes o escríbenos por WhatsApp al (862) 350-1161.",
    v_invalidQuery: "Necesito confirmar el aeropuerto exacto de salida y llegada antes de buscar los vuelos.",
    retrySearchBtn: "Intentar buscar de nuevo",
    v_selectReturn: "Elija su vuelo de regreso.",
    v_payment: "Conectando al sistema seguro.",
    v_cardReady: "Ingrese datos de tarjeta.",
    v_success: "¡Confirmado! Buen viaje.",
    v_cardError: "Error de pago. Verifique datos.",
    v_multiNext: (dest: string) => `Desde ${dest}, ¿a dónde va después?`,
    v_routeReady: "Ruta lista. Buscando.",
    v_nameNext: "Ingrese su fecha de nacimiento.",
    support: "Soporte", privacy: "Privacidad", terms: "Términos",
    voiceOn: "Voz activada", voiceOff: "Voz desactivada", voiceSlow: "Habla lenta", voiceNormal: "Habla normal",
    voiceUnavailable: "La voz no está disponible en este navegador. Siga por el texto — todo está escrito en la pantalla.",
    voiceNoLang: "No hay voz instalada en este dispositivo para este idioma. Siga por el texto.",
    listenAgain: "Escuchar de nuevo",
    voiceFallbackHelp: "Todo funciona por texto: toque las opciones grandes. O hable con una persona por WhatsApp.",
    voiceNotSupported: "Voz no disponible",
    toastOops: "¡Ups!",
    toastSuccessTitle: "¡Compra confirmada!",
    toastSuccessDesc: "Reserva aprobada.",
    toastCardTitle: "Error en la tarjeta",
    toastBookError: "Error en la reserva"
  },
};

const langVoice: Record<Lang, string> = { pt: "pt-BR", en: "en-US", es: "es-ES" };

// Rodada 9 — Fase A (plano-reconstrucao-idoso.md): ordem das perguntas
// mudou de classe-primeiro para origem → destino → datas → viajantes →
// classe. A ordem abaixo é a ordem da máquina; o número do passo é a
// posição nela (13 telas no total). Passos condicionais (ex.: data da
// volta, só ida-e-volta) são pulados — o número seguinte apenas avança.
const STEP_ORDER: FlowStep[] = [
  "greeting", "ask_origin", "destination", "dates", "ask_passengers",
  "ask_class", "ask_return_intention", "return_date", "ask_multi_intention",
  "searching", "offer", "collect_details", "checkout",
];

const STEP_LABELS: Record<Lang, Record<FlowStep, string>> = {
  pt: {
    greeting: "Início", ask_origin: "Origem", destination: "Destino", dates: "Datas",
    ask_passengers: "Viajantes", ask_class: "Classe", ask_return_intention: "Volta",
    return_date: "Data da volta", ask_multi_intention: "Outra cidade", searching: "Buscando",
    search_error: "Erro na busca",
    offer: "Escolha o voo", collect_details: "Seus dados", checkout: "Pagamento",
  },
  en: {
    greeting: "Start", ask_origin: "Origin", destination: "Destination", dates: "Dates",
    ask_passengers: "Travelers", ask_class: "Class", ask_return_intention: "Return",
    return_date: "Return date", ask_multi_intention: "Another city", searching: "Searching",
    search_error: "Search error",
    offer: "Choose your flight", collect_details: "Your details", checkout: "Payment",
  },
  es: {
    greeting: "Inicio", ask_origin: "Origen", destination: "Destino", dates: "Fechas",
    ask_passengers: "Viajeros", ask_class: "Clase", ask_return_intention: "Vuelta",
    return_date: "Fecha de vuelta", ask_multi_intention: "Otra ciudad", searching: "Buscando",
    search_error: "Error de búsqueda",
    offer: "Elija su vuelo", collect_details: "Sus datos", checkout: "Pago",
  },
};

const PREV_STEP: Record<FlowStep, FlowStep | null> = {
  greeting: null,
  ask_origin: "greeting",
  destination: "ask_origin",
  dates: "destination",
  ask_passengers: "dates",
  ask_class: "ask_passengers",
  ask_return_intention: "ask_class",
  return_date: "ask_return_intention",
  ask_multi_intention: "ask_return_intention",
  searching: null,
  search_error: "ask_origin",
  offer: "ask_multi_intention",
  collect_details: "offer",
  checkout: "collect_details",
};

// Rodada 9: campo de data usável. A auditoria 29/nov/2026 mostrou que o
// input nativo mm/dd/yyyy (ordem americana) rejeita digitação inteira e
// o botão do calendário ficava inacessível. Verificação no código: nenhum
// overlay cobre o campo (o botão fixo do microfone fica no rodapé e o
// `main` tem pb-32 de folga; o dropdown de cidades só existe nos passos
// de cidade) — o defeito é o próprio input nativo. Troca: três campos
// curtos Dia/Mês/Ano (mesmo padrão da data de nascimento, que já funciona
// no Terminal) + botão que abre o calendário nativo via showPicker. O
// valor continua YYYY-MM-DD, igual ao que a busca espera.
function isRealDateParts(y: string, m: string, d: string): boolean {
  const yy = Number(y), mm = Number(m), dd = Number(d);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || yy < 1900 || yy > 2100) return false;
  const dt = new Date(yy, mm - 1, dd);
  return dt.getFullYear() === yy && dt.getMonth() === mm - 1 && dt.getDate() === dd;
}

function SeniorDateInput({ value, onChange, labels, lang }: {
  value: string;
  onChange: (v: string) => void;
  labels: { day: string; month: string; year: string; calendarBtn: string; hint: string; invalid: string };
  lang: Lang;
}) {
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const monthRef = useRef<HTMLInputElement>(null);
  const yearRef = useRef<HTMLInputElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);
  const lastEmitted = useRef<string>(value);

  // Sincroniza só quando o valor muda POR FORA (novo trecho, calendário,
  // limpeza). O que o usuário digita aqui não volta por este efeito —
  // senão o campo apagaria a digitação incompleta a cada tecla.
  useEffect(() => {
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    if (!value) { setDay(""); setMonth(""); setYear(""); return; }
    const [y, m, d] = value.split("-");
    setYear(y ?? ""); setMonth(m ?? ""); setDay(d ?? "");
  }, [value]);

  const emit = (d: string, m: string, y: string) => {
    const next = d.length === 2 && m.length === 2 && y.length === 4 && isRealDateParts(y, m, d)
      ? `${y}-${m}-${d}`
      : "";
    lastEmitted.current = next;
    onChange(next);
  };
  const digits = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);
  const complete = day.length === 2 && month.length === 2 && year.length === 4;
  const invalid = complete && !isRealDateParts(year, month, day);

  const openCalendar = () => {
    const el = nativeRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!el) return;
    if (typeof el.showPicker === "function") {
      try { el.showPicker(); } catch { el.focus(); }
    } else {
      el.focus();
    }
  };

  const fieldCls = "h-14 text-lg sm:text-xl text-center rounded-2xl border-2 border-slate-600 bg-slate-800 text-white font-bold focus:border-blue-400";

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4">
      <div className="flex gap-3 sm:gap-4">
        <div className="flex-1">
          <p className="text-slate-400 font-bold mb-2 text-lg">{labels.day}</p>
          <Input
            inputMode="numeric" maxLength={2} value={day} placeholder="29"
            onChange={(e) => { const v = digits(e.target.value, 2); setDay(v); emit(v, month, year); if (v.length === 2) monthRef.current?.focus(); }}
            className={fieldCls}
          />
        </div>
        <div className="flex-1">
          <p className="text-slate-400 font-bold mb-2 text-lg">{labels.month}</p>
          <Input
            ref={monthRef} inputMode="numeric" maxLength={2} value={month} placeholder="12"
            onChange={(e) => { const v = digits(e.target.value, 2); setMonth(v); emit(day, v, year); if (v.length === 2) yearRef.current?.focus(); }}
            className={fieldCls}
          />
        </div>
        <div className="flex-[1.4]">
          <p className="text-slate-400 font-bold mb-2 text-lg">{labels.year}</p>
          <Input
            ref={yearRef} inputMode="numeric" maxLength={4} value={year} placeholder="2026"
            onChange={(e) => { const v = digits(e.target.value, 4); setYear(v); emit(day, month, v); }}
            className={fieldCls}
          />
        </div>
      </div>
      {invalid
        ? <p className="text-amber-400 font-bold text-lg">{labels.invalid}</p>
        : <p className="text-slate-400 font-medium text-lg">{labels.hint}</p>}
      <button
        type="button" onClick={openCalendar}
        className="flex h-16 w-full items-center justify-center gap-3 rounded-2xl border-2 border-slate-600 bg-slate-800 text-xl font-bold text-white transition-all hover:bg-slate-700"
      >
        <Calendar className="h-7 w-7 text-blue-400" />
        {labels.calendarBtn}
      </button>
      {/* Rodada 11 (defeito e): o calendário nativo abria em inglês —
          o Chrome localiza o seletor pelo `lang` do input (o <html>
          do app é en). Sem lang, o idoso via meses/dias em inglês. */}
      <input
        ref={nativeRef} type="date" value={value} tabIndex={-1} aria-hidden="true"
        lang={lang === "en" ? "en-US" : lang === "es" ? "es-ES" : "pt-BR"}
        onChange={(e) => {
          const v = e.target.value;
          lastEmitted.current = v;
          if (v) { const [y, m, d] = v.split("-"); setYear(y ?? ""); setMonth(m ?? ""); setDay(d ?? ""); }
          onChange(v);
        }}
        className="absolute h-0 w-0 opacity-0"
      />
    </div>
  );
}

export default function SeniorTerminal() {
  const { language: globalLang, setLanguage: setGlobalLang } = useI18n();
  const lang = (globalLang || "pt") as Lang;
  const t = T[lang];
  const [isListening, setIsListening] = useState(false);

  const [step, setStep] = useState<FlowStep>("greeting");
  // Lote 4 Jornada Única: dados do passageiro um cartão por pergunta
  // (nome → nascimento → telefone → e-mail → sexo → conferir documento),
  // cognitivo do início ao fim, sem formulário inteiro de uma vez.
  const [detailStep, setDetailStep] = useState(0);
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [gender, setGender] = useState<"m" | "f" | "">("");
  
  const [tripType, setTripType] = useState<"one-way" | "round-trip" | "multi-city">("one-way");
  const [cabinClass, setCabinClass] = useState<string>("economy");
  const [returnDate, setReturnDate] = useState("");
  const [legs, setLegs] = useState<Leg[]>([]);
  const [currentLeg, setCurrentLeg] = useState(1);
  
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  
  const [originQuery, setOriginQuery] = useState("");
  const [originIata, setOriginIata] = useState("");
  const [originResults, setOriginResults] = useState<any[]>([]);
  const debouncedOrigin = useDebounce(originQuery, 500);

  const [destQuery, setDestQuery] = useState("");
  const [destIata, setDestIata] = useState("");
  const [destResults, setDestResults] = useState<any[]>([]);
  const debouncedDest = useDebounce(destQuery, 500);

  const [travelDate, setTravelDate] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dobDay, setDobDay] = useState("");
  const [dobMonth, setDobMonth] = useState("");
  const [dobYear, setDobYear] = useState("");
  
  const [selectedFlight, setSelectedFlight] = useState<any>(null);
  const [fetchedFlights, setFetchedFlights] = useState<any[]>([]);
  const [offerPage, setOfferPage] = useState(0);
  const [selectedOutboundSlice, setSelectedOutboundSlice] = useState<any>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchErrorMsg, setSearchErrorMsg] = useState<string | null>(null);
  const [bookingData, setBookingData] = useState<{ clientSecret: string; bookingId: number; referenceCode: string; amount: number; currency: string } | null>(null);

  const [, setLocation] = useLocation();
  const { toast } = useToast();

  // Rodada 8: controle de voz visível + diagnóstico — antes não
  // havia nenhum controle (sem liga/desliga, sem velocidade) e o
  // Terminal calava em silêncio quando o navegador não tinha voz
  // instalada (re-QA 7: "Nothing played" no Chrome do PC).
  const [voiceOn, setVoiceOn] = useState(true);
  // Part C/D (2026-12-09): compact adaptive shell + dynamic AI layer.
  const [showLeftPanel, setShowLeftPanel] = useState(() => typeof window === "undefined" || window.innerWidth >= 1024);
  const [showRightPanel, setShowRightPanel] = useState(() => typeof window === "undefined" || window.innerWidth >= 1024);
  const [fontScale, setFontScale] = useState(1);
  const [aiText, setAiText] = useState("");
  const [aiProposals, setAiProposals] = useState<SeniorProposal[]>([]);
  const [aiSource, setAiSource] = useState<"ai" | "local" | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  // MIA no Sênior (12/dez/2026): conversa visível em bolhas compactas,
  // mesma MIA do /mia — resposta escrita + falada pela voz natural.
  const [miaMessages, setMiaMessages] = useState<Array<{ role: "user" | "mia"; text: string }>>([]);
  const [confirmedNeeds, setConfirmedNeeds] = useState<Array<{ kind: string; label: string; evidence: string }>>([]);
  // MIA Sênior completa (13/dez/2026): viagem em trechos, supervisão,
  // assistência registrada e nome conferido letra por letra.
  const [assistTrip, setAssistTrip] = useState<SeniorTrip | null>(null);
  const [assistanceReviewed, setAssistanceReviewed] = useState(false);
  const [nameDocConfirmed, setNameDocConfirmed] = useState(false);
  const [tripConfirmed, setTripConfirmed] = useState(false);
  const [confirmedFields, setConfirmedFields] = useState<Array<{ key: string; label: string }>>([]);
  const [voiceSlow, setVoiceSlow] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus | null>(null);
  // Voz feminina natural (ordem do Michel 2026-12-09): padrão é a
  // melhor voz feminina do idioma; o seletor guarda a escolha por
  // idioma no aparelho. "" = automática (recomendada).
  const [voiceChoice, setVoiceChoice] = useState<string>(() => {
    try { return localStorage.getItem(`senior_voice_${lang}`) || ""; } catch { return ""; }
  });
  useEffect(() => {
    try { setVoiceChoice(localStorage.getItem(`senior_voice_${lang}`) || ""); } catch { setVoiceChoice(""); }
  }, [lang]);

  // Rodada 6: voz natural (ver @/lib/senior-voice) — melhor voz
  // pt-BR/en-US/es-ES do aparelho (Natural/Neural > Google >
  // Microsoft > Luciana), rate/pitch por idioma (Gemini) e fala em
  // frases com pausas (500ms fim de frase, 250ms vírgula). Antes:
  // voz padrão do sistema, rate 0.95 fixo, sem pitch, tudo de uma
  // vez. Um speak novo cancela o anterior, como antes.
  // Rodada 8: respeita o liga/desliga e a velocidade lenta.
  const speak = (text: string) => {
    if (!voiceOn) return;
    speakNaturally(text, langVoice[lang] as VoiceLang, { rateScale: voiceSlow ? 0.82 : 1, voiceName: voiceChoice || null });
  };

  // Rodada 8: diagnostica a voz na abertura e quando o idioma muda;
  // o resultado aparece na barra de controle, em vez de calar.
  useEffect(() => {
    let alive = true;
    void checkVoiceAvailable(langVoice[lang] as VoiceLang).then((st) => {
      if (alive) setVoiceStatus(st);
    });
    return () => {
      alive = false;
    };
  }, [lang]);

  const [visitorId] = useState(() => {
    let vid = localStorage.getItem("senior_visitor_id");
    if (!vid) {
      vid = "sen_" + Math.random().toString(36).substring(2, 11);
      localStorage.setItem("senior_visitor_id", vid);
    }
    return vid;
  });

  const [confusionCounter, setConfusionCounter] = useState(0);

  // Rodada 9 — Fase A item 4: confirmação falada antes de avançar. A voz
  // do Terminal repete o que entendeu ("Você vai sair de Newark, dia 15 de
  // dezembro, certo?") e o idoso confirma com Sim ou corrige com Não. Vale
  // para origem, destino, datas (ida/volta) e viajantes, no fluxo por
  // toque; o fluxo por voz já recebe a resposta falada da voz do Terminal
  // e avança direto.
  type ConfirmKind = "origin" | "destination" | "dates" | "return_date" | "passengers";
  const [confirmKind, setConfirmKind] = useState<ConfirmKind | null>(null);

  const [disambiguateState, setDisambiguateState] = useState<{
    targetStep: "ask_origin" | "destination";
    cityLabel: string;
    options: PlaceSuggestion[];
    recommendedOption: PlaceSuggestion | null;
    silenceCount: number;
  } | null>(null);

  /** Short tap label: "São Paulo/Guarulhos International" -> "Guarulhos"; "LaGuardia" -> "LaGuardia". */
  const shortAirportLabel = (place: PlaceSuggestion): string => {
    const afterSlash = (place.name || "").split("/").pop() || place.name;
    return afterSlash.replace(/ International$/i, "").trim() || place.name;
  };

  const isInternationalLeg = (
    targetStep: "ask_origin" | "destination",
    options: PlaceSuggestion[],
  ): PlaceSuggestion | null => {
    const pairedIata = targetStep === "destination" ? originIata : destIata;
    if (!pairedIata) return null;
    // Detect cross-border pair (e.g. US origin EWR + Brazilian destination São Paulo -> GRU)
    const optionCountries = new Set(options.map((o) => (o.countryName || "").toLowerCase()));
    const pairedLocal = searchLocalAirports(pairedIata, 1)[0];
    if (
      pairedLocal &&
      pairedLocal.countryName &&
      !optionCountries.has(pairedLocal.countryName.toLowerCase())
    ) {
      // International hub heuristic: GRU for São Paulo, JFK for New York, LHR for London
      const intlHubPriority = ["GRU", "JFK", "LHR", "CDG", "GIG", "EZE"];
      const hub = options.find((o) => intlHubPriority.includes(o.iataCode.toUpperCase()));
      return hub || options[0];
    }
    return null;
  };

  const enterDisambiguation = (
    targetStep: "ask_origin" | "destination",
    cityLabel: string,
    options: PlaceSuggestion[],
  ) => {
    setOriginResults([]);
    setDestResults([]);
    const recommended = isInternationalLeg(targetStep, options);
    setDisambiguateState({
      targetStep,
      cityLabel,
      options,
      recommendedOption: recommended,
      silenceCount: 0,
    });

    if (recommended) {
      const prompt =
        lang === "pt"
          ? `Para voos internacionais, o aeroporto é ${shortAirportLabel(recommended)} (${recommended.iataCode}). Tudo bem seguir com ${recommended.iataCode}?`
          : lang === "es"
            ? `Para vuelos internacionales, el aeropuerto es ${shortAirportLabel(recommended)} (${recommended.iataCode}). ¿Seguimos con ${recommended.iataCode}?`
            : `For international flights, the airport is ${shortAirportLabel(recommended)} (${recommended.iataCode}). Is it okay to continue with ${recommended.iataCode}?`;
      speak(prompt);
    } else {
      const listText = options.map((o) => `${shortAirportLabel(o)} (${o.iataCode})`).join(", ");
      const prompt =
        lang === "pt"
          ? `${cityLabel} tem mais de um aeroporto principal: ${listText}. Qual você prefere?`
          : lang === "es"
            ? `${cityLabel} tiene más de un aeropuerto principal: ${listText}. ¿Cuál prefieres?`
            : `${cityLabel} has multiple main airports: ${listText}. Which one do you prefer?`;
      speak(prompt);
    }
  };

  const matchDisambiguationChoice = (
    transcripts: string[],
    current: NonNullable<typeof disambiguateState>,
  ): PlaceSuggestion | null => {
    for (const raw of transcripts) {
      const norm = raw.toLowerCase().trim();
      if (!norm) continue;
      if (
        current.recommendedOption &&
        /\b(sim|yes|si|sí|ok|pode|tudo bem|confirm)\b/.test(norm)
      ) {
        return current.recommendedOption;
      }
      if (
        current.recommendedOption &&
        current.options.length === 2 &&
        /\b(nao|não|no|outro|other)\b/.test(norm)
      ) {
        return (
          current.options.find((o) => o.iataCode !== current.recommendedOption!.iataCode) ||
          null
        );
      }
      // Only tokens UNIQUE to one option may match. The Gem's version matched
      // any name token, so "paulo" and "international" (shared by GRU and CGH)
      // silently picked the first option (GRU) when the user repeated "São Paulo".
      const optionTokens = current.options.map((o) =>
        new Set(
          o.name
            .toLowerCase()
            .split(/[\s/()-]+/)
            .filter((w) => w.length >= 4),
        ),
      );
      const tokenOwners = new Map<string, number>();
      for (const set of optionTokens) {
        for (const tok of set) tokenOwners.set(tok, (tokenOwners.get(tok) || 0) + 1);
      }
      for (let oi = 0; oi < current.options.length; oi++) {
        const opt = current.options[oi];
        const iata = opt.iataCode.toLowerCase();
        const uniqueTokens = [...optionTokens[oi]].filter((tok) => tokenOwners.get(tok) === 1);
        if (
          norm.includes(iata) ||
          norm.replace(/\s+/g, "").includes(iata) ||
          (iata === "gru" && norm.includes("cumbica")) ||
          uniqueTokens.some((tok) => norm.includes(tok))
        ) {
          return opt;
        }
      }
    }
    return null;
  };

  // Monitorar blocos para comandos de voz do admin
  useEffect(() => {
    if (step === "greeting") return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/live-sessions/visitor/${visitorId}/blocks?sharedOnly=true`);
        if (res.ok) {
          const blocks = await res.json();
          const lastVoicePrompt = blocks
            .filter((b: any) => b.blockType === "voice_prompt")
            .sort((a: any, b: any) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())[0];

          if (lastVoicePrompt && lastVoicePrompt.payload?.text) {
            const lastProcessed = localStorage.getItem("last_voice_prompt_id");
            if (lastProcessed !== String(lastVoicePrompt.id)) {
              speak(lastVoicePrompt.payload.text);
              localStorage.setItem("last_voice_prompt_id", String(lastVoicePrompt.id));
            }
          }
        }
      } catch (err) {
        console.error("Erro ao verificar blocos de voz:", err);
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [visitorId, step]);

  const cityLabel = (q: string) => q.replace(/\s*\([A-Za-z]{3}\)\s*$/, "").trim() || q;
  const confirmText = (kind: ConfirmKind): string => {
    switch (kind) {
      case "origin": return (t.confirmOrigin as any)(cityLabel(originQuery));
      case "destination": return (t.confirmDest as any)(cityLabel(destQuery));
      case "dates": return currentLeg > 1
        ? (t.confirmDateLeg as any)(formatFlightDateOnly(travelDate, lang), cityLabel(destQuery))
        : (t.confirmDate as any)(formatFlightDateOnly(travelDate, lang));
      case "return_date": return (t.confirmReturnDate as any)(formatFlightDateOnly(returnDate, lang));
      case "passengers": return (t.confirmPassengers as any)(adults + children + infants, adults, children, infants);
    }
  };
  useEffect(() => {
    if (confirmKind) speak(confirmText(confirmKind));
  }, [confirmKind]);
  const confirmYes = () => {
    const kind = confirmKind;
    setConfirmKind(null);
    if (!kind) return;
    if (kind === "origin") {
      setStep("destination");
      speak(tripType === "multi-city" ? (t.v_toLegCity as any)(cityLabel(originQuery)) : t.v_toCity as string);
    } else if (kind === "destination") {
      setStep("dates");
      speak(currentLeg > 1 ? (t.v_askDateLeg as any)(cityLabel(destQuery)) : t.v_askDate as string);
    } else if (kind === "dates") {
      handleDateNext();
    } else if (kind === "return_date") {
      void handleSearchFlights();
    } else if (kind === "passengers") {
      setStep("ask_class");
      speak(t.v_askClass as string);
    }
  };
  const confirmNo = () => {
    const kind = confirmKind;
    setConfirmKind(null);
    if (kind === "origin") { setOriginIata(""); setOriginQuery(""); }
    else if (kind === "destination") { setDestIata(""); setDestQuery(""); }
    // datas e viajantes: só fecha o painel, os valores ficam na tela p/ corrigir.
  };

  const startVoiceRecognition = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast({
        title: t.voiceNotSupported as string,
        description: t.voiceUnavailable as string,
        variant: "destructive"
      });
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = langVoice[lang];
    recognition.interimResults = false;
    recognition.maxAlternatives = 5;

    const notifyVoiceRetry = (heard?: string) => {
      const msg =
        lang === "pt"
          ? heard
            ? `Ouvi "${heard}", mas não identifiquei o aeroporto. Fale o nome da cidade (ex.: Newark) ou toque na lista abaixo.`
            : "Não consegui ouvir com clareza. Tente novamente ou digite no campo."
          : lang === "es"
            ? heard
              ? `Escuché "${heard}", pero no identifiqué el aeropuerto. Diga el nombre de la ciudad o elija de la lista.`
              : "No pude escuchar con claridad. Intente de nuevo o escriba en el campo."
            : heard
              ? `I heard "${heard}", but couldn't match an airport. Say the city name (e.g., Newark) or tap a suggestion below.`
              : "I couldn't hear clearly. Please try again or type in the box.";
      toast({ title: (t.voiceNotSupported as string) || "Voice", description: msg });
      speak(msg);
    };

    recognition.onstart = () => {
      setIsListening(true);
      // Cala a voz do Terminal enquanto ouve (cancela fala + pausas pendentes).
      stopNaturalSpeech();
    };

    recognition.onresult = async (event: any) => {
      const resultList = event.results?.[0];
      const alternatives: string[] = resultList
        ? Array.from({ length: resultList.length }, (_, idx) => resultList[idx]?.transcript || "").filter(Boolean)
        : [];
      const transcript = alternatives[0] || "";
      console.log("Reconhecido:", alternatives);
      
      if (disambiguateState) {
        const chosen = matchDisambiguationChoice(alternatives, disambiguateState);
        if (chosen) {
          const target = disambiguateState.targetStep;
          setDisambiguateState(null);
          setConfusionCounter(0);
          if (target === "ask_origin") {
            handleOriginSelect(chosen);
          } else {
            handleDestSelect(chosen);
          }
          return;
        }
        const nextSilence = disambiguateState.silenceCount + 1;
        setDisambiguateState({ ...disambiguateState, silenceCount: nextSilence });
        if (nextSilence === 1) {
          const optNames = disambiguateState.options
            .map((o) => `${shortAirportLabel(o)} (${o.iataCode})`)
            .join(" ou ");
          const reprompt =
            lang === "pt"
              ? `Não ouvi sua resposta. Toque em ${optNames} na tela, ou diga o nome do aeroporto.`
              : lang === "es"
                ? `No escuché su respuesta. Toque ${optNames} en la pantalla, o diga el nombre del aeropuerto.`
                : `I didn't hear your choice. Tap ${optNames} on screen, or say the airport name.`;
          speak(reprompt);
        }
        // On 2nd non-answer: keep tap buttons pinned on screen with microphone paused (no endless loop)
        return;
      }

      if (step === "ask_origin" || step === "destination") {
        const spokenResult = resolveSpokenAirports(alternatives);
        if (spokenResult.kind === "single") {
          setConfusionCounter(0);
          if (step === "ask_origin") {
            handleOriginSelect(spokenResult.place);
          } else {
            handleDestSelect(spokenResult.place);
          }
          return;
        }
        if (spokenResult.kind === "ambiguous") {
          setConfusionCounter(0);
          enterDisambiguation(step, spokenResult.cityLabel, spokenResult.options);
          return;
        }
      }

      let matched = false;

      if (step === "ask_class") {
        const text = transcript.toLowerCase();
        if (text.includes("econom") || text.includes("eco")) { setCabinClass("economy"); setStep("ask_return_intention"); speak(t.v_askReturn as string); matched = true; }
        else if (text.includes("premi")) { setCabinClass("premium_economy"); setStep("ask_return_intention"); speak(t.v_askReturn as string); matched = true; }
        else if (text.includes("busin") || text.includes("execut") || text.includes("ejecut")) { setCabinClass("business"); setStep("ask_return_intention"); speak(t.v_askReturn as string); matched = true; }
        else if (text.includes("first") || text.includes("primeir") || text.includes("primer")) { setCabinClass("first"); setStep("ask_return_intention"); speak(t.v_askReturn as string); matched = true; }
      } else if (step === "ask_return_intention") {
        const text = transcript.toLowerCase();
        if (text.includes("si") || text.includes("yes") || text.includes("sim")) {
          setTripType("round-trip");
          setStep("return_date");
          speak(t.v_yesReturn as string);
          matched = true;
        } else if (text.includes("no") || text.includes("não")) {
          setTripType("one-way");
          setStep("ask_multi_intention");
          speak(t.v_noReturn as string);
          matched = true;
        }
      } else if (step === "ask_multi_intention") {
        const text = transcript.toLowerCase();
        if (text.includes("si") || text.includes("yes") || text.includes("sim")) {
          setTripType("multi-city");
          const newLeg = { originQuery, originIata, destQuery, destIata, travelDate };
          setLegs(prev => [...prev, newLeg]);
          setCurrentLeg(c => c + 1);
          setStep("destination"); setOriginIata(destIata); setOriginQuery(destQuery); setDestIata(""); setDestQuery(""); setTravelDate("");
          speak((t.v_multiNext as any)(destIata));
          matched = true;
        } else if (text.includes("no") || text.includes("não")) {
          if (currentLeg > 1) {
            const newLeg = { originQuery, originIata, destQuery, destIata, travelDate };
            setLegs(prev => [...prev, newLeg]);
          }
          handleSearchFlights();
          matched = true;
        }
      }

      if (!matched) {
        try {
          const res = await fetch("/api/senior/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transcript, currentStep: step, language: lang, visitorId,
              state: { originQuery, destQuery, travelDate, tripType, cabinClass }
            })
          });
          const data = await res.json();
          if (data.understood) {
            setConfusionCounter(0);
            if (step === "ask_class" && data.value) {
              setCabinClass(data.value); setStep("ask_return_intention"); speak(data.response || t.v_askReturn as string);
            } else if (step === "ask_return_intention" && typeof data.value === "boolean") {
              if (data.value) { setTripType("round-trip"); setStep("return_date"); speak(data.response || t.v_yesReturn as string); }
              else { setTripType("one-way"); setStep("ask_multi_intention"); speak(data.response || t.v_noReturn as string); }
            } else if (step === "ask_multi_intention" && typeof data.value === "boolean") {
              if (data.value) { 
                setTripType("multi-city");
                const newLeg = { originQuery, originIata, destQuery, destIata, travelDate };
                setLegs(prev => [...prev, newLeg]);
                setCurrentLeg(c => c + 1);
                setStep("destination"); setOriginIata(destIata); setOriginQuery(destQuery); setDestIata(""); setDestQuery(""); setTravelDate("");
                speak(data.response || (t.v_multiNext as any)(destIata));
              } else {
                if (currentLeg > 1) { const newLeg = { originQuery, originIata, destQuery, destIata, travelDate }; setLegs(prev => [...prev, newLeg]); }
                handleSearchFlights();
              }
            } else {
              if (data.response) speak(data.response);
              if (step === "ask_origin" || step === "destination") {
                const retryResult = resolveSpokenAirports([transcript]);
                if (retryResult.kind === "single") {
                  if (step === "ask_origin") handleOriginSelect(retryResult.place);
                  else handleDestSelect(retryResult.place);
                } else if (retryResult.kind === "ambiguous") {
                  enterDisambiguation(step, retryResult.cityLabel, retryResult.options);
                } else {
                  // Never advance or leave raw city text without IATA; keep user on airport step
                  if (step === "ask_origin") setOriginQuery(transcript);
                  else setDestQuery(transcript);
                }
              }
              if (step === "collect_details") setFirstName(transcript);
            }
          } else {
            setConfusionCounter(prev => prev + 1);
            if (step === "ask_origin" || step === "destination") {
              setOriginQuery(step === "ask_origin" ? transcript : originQuery);
              if (step === "destination") setDestQuery(transcript);
              notifyVoiceRetry(transcript);
            }
          }
        } catch (e) {
          console.error(e);
          notifyVoiceRetry(transcript);
        }
      }
    };

    recognition.onnomatch = () => {
      setIsListening(false);
      notifyVoiceRetry();
    };
    recognition.onerror = (event: any) => {
      setIsListening(false);
      if (event?.error !== "aborted") {
        notifyVoiceRetry();
      }
    };
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  useEffect(() => {
    /* Rodada 11 (defeito c): o passo 2 não mostrava sugestão nenhuma —
       a rota /api/places/search depende do token Duffel e devolve []
       sem ele (preview). Mesmo padrão P0-2 do LocationSearch: o cache
       curado responde na hora; a API, quando responde, vem primeiro e
       é mesclada sem duplicar IATA. Sem token, fica só o cache. */
    const fetchPlaces = async (query: string, setter: any) => {
      if (query.length < 2) { setter([]); return; }
      const cached = searchLocalAirports(query);
      setter(cached);
      try {
        const res = await fetch(`/api/places/search?query=${encodeURIComponent(query)}`);
        const data = await res.json();
        const apiResults: any[] = Array.isArray(data)
          ? data
          : data?.status === "ok" && Array.isArray(data.places)
            ? data.places
            : [];
        if (apiResults.length > 0) {
          const seen = new Set(apiResults.map((p) => (p.iataCode || "").toUpperCase()));
          setter([
            ...apiResults,
            ...cached.filter((p) => !seen.has((p.iataCode || "").toUpperCase())),
          ]);
        }
      } catch (e) { /* Mantém o cache local: sem token Duffel a busca não morre. */ }
    };
    if (debouncedOrigin && !originIata) fetchPlaces(debouncedOrigin, setOriginResults);
  }, [debouncedOrigin, originIata]);

  useEffect(() => {
    const fetchPlaces = async (query: string, setter: any) => {
      if (query.length < 2) { setter([]); return; }
      const cached = searchLocalAirports(query);
      setter(cached);
      try {
        const res = await fetch(`/api/places/search?query=${encodeURIComponent(query)}`);
        const data = await res.json();
        const apiResults: any[] = Array.isArray(data)
          ? data
          : data?.status === "ok" && Array.isArray(data.places)
            ? data.places
            : [];
        if (apiResults.length > 0) {
          const seen = new Set(apiResults.map((p) => (p.iataCode || "").toUpperCase()));
          setter([
            ...apiResults,
            ...cached.filter((p) => !seen.has((p.iataCode || "").toUpperCase())),
          ]);
        }
      } catch (e) { /* Mantém o cache local: sem token Duffel a busca não morre. */ }
    };
    if (debouncedDest && !destIata) fetchPlaces(debouncedDest, setDestResults);
  }, [debouncedDest, destIata]);

  const handleOriginSelect = (place: any) => {
    setOriginIata(place.iataCode);
    setOriginQuery(`${place.cityName || place.name} (${place.iataCode})`);
    setOriginResults([]);
    // Rodada 9: não avança direto — pede confirmação falada primeiro.
    setConfirmKind("origin");
  };

  const handleDestSelect = (place: any) => {
    setDestIata(place.iataCode);
    setDestQuery(`${place.cityName || place.name} (${place.iataCode})`);
    setDestResults([]);
    // Rodada 9: não avança direto — pede confirmação falada primeiro.
    setConfirmKind("destination");
  };

  const handleDateNext = () => {
    if (!travelDate) return;
    if (currentLeg === 1) { setStep("ask_passengers"); speak(t.v_askPassengers as string); }
    else { setStep("ask_multi_intention"); speak(t.v_askMulti as string); }
  };

  const handleSearchFlights = async () => {
    if (!originIata || !destIata) {
      const msg = t.v_invalidQuery as string;
      toast({ title: t.toastOops as string, description: msg, variant: "destructive" });
      speak(msg);
      setStep(!originIata ? "ask_origin" : "destination");
      return;
    }

    setSearchErrorMsg(null);
    setStep("searching");
    setIsSearching(true);
    speak(t.v_searching as string);
    try {
      let url = `/api/flights/search?passengers=${adults + children + infants}&adults=${adults}&children=${children}&infants=${infants}&cabinClass=${cabinClass}&tripType=${tripType}`;
      if (tripType === "multi-city") {
        const flightsArray = [...legs].map(leg => ({ origin: leg.originIata, destination: leg.destIata, date: leg.travelDate }));
        if (flightsArray.length < currentLeg) { flightsArray.push({ origin: originIata, destination: destIata, date: travelDate }); }
        url += `&flights=${encodeURIComponent(JSON.stringify(flightsArray))}`;
      } else {
        url += `&origin=${originIata}&destination=${destIata}&date=${travelDate}`;
        if (tripType === "round-trip" && returnDate) { url += `&returnDate=${returnDate}`; }
      }
      const res = await fetch(url);
      const payload = await res.json();

      if (payload?.status === "invalid_query") {
        const msg = t.v_invalidQuery as string;
        toast({ title: t.toastOops as string, description: msg, variant: "destructive" });
        speak(msg);
        setStep(payload.field === "destination" ? "destination" : "ask_origin");
        return;
      }

      if (!res.ok || payload?.status === "provider_error") {
        const errMsg = t.v_providerError as string;
        setSearchErrorMsg(errMsg);
        toast({ title: t.toastOops as string, description: errMsg, variant: "destructive" });
        speak(errMsg);
        setStep("search_error");
        return;
      }

      const flights = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.offers)
          ? payload.offers
          : [];

      if (flights.length > 0) {
        setFetchedFlights(flights.sort((a: any, b: any) => parseFloat(a.price) - parseFloat(b.price)));
        setOfferPage(0);
        setSelectedOutboundSlice(null);
        setStep("offer");
        speak(tripType === "round-trip" ? t.v_foundRT as string : t.v_foundFlights as string);
      } else {
        const noOffersMsg = t.v_noFlights as string;
        toast({ title: t.toastOops as string, description: noOffersMsg, variant: "destructive" });
        setStep("ask_origin");
        speak(noOffersMsg);
      }
    } catch (e) {
      const errMsg = t.v_providerError as string;
      setSearchErrorMsg(errMsg);
      toast({ title: t.toastOops as string, description: errMsg, variant: "destructive" });
      speak(errMsg);
      setStep("search_error");
    } finally {
      setIsSearching(false);
    }
  };

  const createBooking = async (flight: any) => {
    setSelectedFlight(flight);
    speak(t.v_payment as string);
    try {
      const p = {
        type: "adult", givenName: firstName, familyName: lastName,
        bornOn: `${dobYear}-${dobMonth.padStart(2, '0')}-${dobDay.padStart(2, '0')}`,
        gender: gender || "m",
        email: contactEmail.trim(), phoneNumber,
        passengerId: flight.passengers?.[0]?.passengerId,
      };
      const res = await fetch("/api/bookings", {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flightData: flight, passengerDetails: [p], contactEmail: contactEmail.trim(),
          contactPhone: phoneNumber, totalPrice: flight.price, currency: flight.currency
        })
      });
      const data = await res.json();
      if (res.ok && data.clientSecret) {
        saveBookingProof({
          bookingId: data.booking?.id,
          referenceCode: data.booking?.referenceCode,
          contactEmail: data.booking?.contactEmail,
        });
        setBookingData({
          clientSecret: data.clientSecret, bookingId: data.booking.id,
          referenceCode: data.booking.referenceCode, amount: parseFloat(flight.price), currency: flight.currency
        });
        setStep("checkout"); speak(t.v_cardReady as string);
      } else if (data?.code === "registration_required" || data?.code === "registration_incomplete") {
         // Sênior também: compra só com e-mail, telefone e endereço
         // cadastrados (ordem 20/dez/2026 21:00). Um passo de cada vez:
         // explica em voz alta e leva direto pra completar o cadastro.
         const msg = String(data.error || t.v_cardError);
         toast({ title: msg, variant: "destructive" }); speak(msg);
         setLocation(data.completeProfileUrl || "/profile");
      } else {
         toast({ title: t.v_cardError as string, variant: "destructive" }); speak(t.v_cardError as string);
      }
    } catch (e) { toast({ title: t.toastBookError as string, variant: "destructive" }); }
  };

  const handleExit = () => setLocation("/");

  // Rodada 9: número do passo (1..13) e Voltar. Na tela de ofertas, o
  // Voltar primeiro desfaz a escolha da ida (volta à lista de ida);
  // depois volta à pergunta anterior (data da volta p/ ida-e-volta,
  // "outra cidade?" p/ só ida). Durante a busca não há Voltar.
  // The error screen is the searching step in an error state, not a 14th
  // step — keep its number on the searching position instead of 0.
  const stepNumber = (step === "search_error" ? STEP_ORDER.indexOf("searching") : STEP_ORDER.indexOf(step)) + 1;
  const stepPromptText = (s: FlowStep): string => {
    switch (s) {
      case "greeting": return t.v_welcome as string;
      case "ask_origin": return t.v_fromCity as string;
      case "destination": return t.v_toCity as string;
      case "dates": return t.v_askDate as string;
      case "ask_passengers": return t.v_askPassengers as string;
      case "ask_class": return t.v_askClass as string;
      case "ask_return_intention": return t.v_askReturn as string;
      case "return_date": return t.v_yesReturn as string;
      case "ask_multi_intention": return t.v_askMulti as string;
      case "searching": return t.v_searching as string;
      case "search_error": return t.v_providerError as string;
      case "offer": return t.v_foundFlights as string;
      case "collect_details": return t.v_askName as string;
      case "checkout": return t.v_cardReady as string;
    }
  };
  const canGoBack = step !== "greeting" && step !== "searching";
  const goBack = () => {
    if (step === "offer" && selectedOutboundSlice) {
      setSelectedOutboundSlice(null);
      setOfferPage(0);
      speak(t.v_foundRT as string);
      return;
    }
    let prev: FlowStep | null = PREV_STEP[step];
    if (step === "offer") prev = tripType === "round-trip" ? "return_date" : "ask_multi_intention";
    if (step === "ask_multi_intention" && currentLeg > 1) prev = "dates";
    else if (step === "ask_multi_intention" && tripType === "round-trip") prev = "return_date";
    if (prev) {
      setStep(prev);
      speak(stepPromptText(prev));
    }
  };

  // Rodada 9 — Fase A: "Falar com uma pessoa" fixo em TODAS as telas.
  // WhatsApp com mensagem pronta e o contexto da viagem já preenchido,
  // para o idoso não precisar redigitar nada.
  const whatsappHref = buildWhatsAppHref(buildWhatsAppMessage({
    language: lang,
    topic: lang === "en" ? "Senior Terminal" : lang === "es" ? "Terminal Sénior" : "Terminal Sênior",
    details: [
      originIata ? `${lang === "en" ? "From" : lang === "es" ? "Desde" : "Saída"}: ${originQuery || originIata}` : null,
      destIata ? `${lang === "en" ? "To" : lang === "es" ? "Hasta" : "Destino"}: ${destQuery || destIata}` : null,
      travelDate ? `${lang === "en" ? "Outbound" : lang === "es" ? "Ida" : "Ida"}: ${travelDate}` : null,
      returnDate ? `${lang === "en" ? "Return" : lang === "es" ? "Vuelta" : "Volta"}: ${returnDate}` : null,
      `${adults + children + infants} ${lang === "en" ? "traveler(s)" : lang === "es" ? "viajero(s)" : "viajante(s)"}`,
    ],
  }));

  // Part D: interpret free speech/text into proposals. AI endpoint first;
  // honest labeled local fallback. Nothing applies until confirmed.
  const runDynamicAi = async () => {
    const text = aiText.trim();
    if (!text || aiBusy) return;
    setAiBusy(true);
    setAiText("");
    setMiaMessages((prev) => [...prev.slice(-5), { role: "user" as const, text }]);
    let miaReplied = false;
    const pushMia = (reply?: string) => {
      const clean = String(reply || "").trim();
      if (!clean) return;
      miaReplied = true;
      setMiaMessages((prev) => [...prev.slice(-5), { role: "mia" as const, text: clean }]);
      speak(clean);
    };
    let proposals: SeniorProposal[] = [];
    let source: "ai" | "local" = "local";
    // Trechos + assistência: extração local determinística sempre roda
    // (correção vence o entendimento anterior); a IA pode enriquecer.
    const localTrip = extractSeniorTrip(text, lang, assistTrip);
    if (localTrip && localTrip !== assistTrip) { setAssistTrip(localTrip); setTripConfirmed(false); }
    const localNeeds = extractAssistNeeds(text, lang);
    try {
      const res = await fetch("/api/senior/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          transcript: text,
          currentStep: step,
          language: lang,
          state: { originQuery, destQuery, travelDate, returnDate, adults, children, infants, cabinClass, tripType, confirmedNeeds, confirmedFields },
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.response) pushMia(String(data.response));
      if (res.ok && data?.understood) {
        source = "ai";
        const f = data.fields || {};
        const mk = (key: string, label: string, value?: string): SeniorProposal =>
          ({ id: `ai-${key}`, kind: "field", key, label, value, evidence: `“${text}”` });
        if (f.origin) proposals.push(mk("origin", `Vai sair de ${f.origin}`, String(f.origin)));
        if (f.destination) proposals.push(mk("destination", `Quer ir para ${f.destination}`, String(f.destination)));
        if (f.travelMonth) proposals.push(mk("travelMonth", f.travelDay ? `Quer viajar dia ${f.travelDay}/${f.travelMonth} (ano: confirmar)` : `Quer viajar no mês ${f.travelMonth} (dia e ano: confirmar)`, f.travelDay ? `${f.travelMonth}/${f.travelDay}` : String(f.travelMonth)));
        if (f.passengers) proposals.push(mk("passengers", `São ${f.passengers} viajante(s)`, String(f.passengers)));
        if (f.cabinClass) proposals.push(mk("cabinClass", `Classe: ${f.cabinClass}`, String(f.cabinClass)));
        if (f.tripType) proposals.push(mk("tripType", f.tripType === "round-trip" ? "Quer ida e volta" : "Quer só ida", String(f.tripType)));
        for (const n of data.needs || []) {
          proposals.push({ id: `ai-need-${n.kind}`, kind: "need", key: n.kind, label: n.label, evidence: n.evidence || `“${text}”` });
        }
        // Trechos da IA só entram se a extração local não achou viagem.
        if (!localTrip && Array.isArray(data.trip?.legs) && data.trip.legs.length) {
          setAssistTrip({
            legs: data.trip.legs.map((l: any) => ({
              originCity: String(l.originCity || ""), originIata: null,
              destCity: String(l.destCity || ""), destIata: null,
              groundNote: l.groundNote || undefined,
              month: l.month ?? null, day: l.day ?? null,
              stopoverDays: l.stopoverDays ?? null,
              separateTicket: !!l.separateTicket,
            })),
            openJaw: !!data.trip.openJaw,
            multiCity: data.trip.legs.length >= 2,
            evidence: text,
          });
          setTripConfirmed(false);
        }
        if (!data.response && data.confirmation) pushMia(String(data.confirmation));
      }
    } catch {
      // fall through to local interpreter
    }
    if (!proposals.length) {
      proposals = interpretSeniorText(text);
      source = "local";
      if (proposals.length) pushMia(plainConfirmation(proposals));
    }
    // Necessidades de assistência detectadas localmente entram como
    // proposta p/ confirmar (sem duplicar o que a IA já propôs).
    for (const n of localNeeds) {
      if (!proposals.some((x) => x.kind === "need" && x.key === n.kind)
        && !confirmedNeeds.some((x) => x.kind === n.kind)) {
        proposals.push({ id: `local-need-${n.kind}`, kind: "need", key: n.kind, label: n.label, evidence: n.evidence });
      }
    }
    // Resumo "Entendi…" dos trechos antes de qualquer busca.
    if (localTrip && localTrip.legs.length >= 2 && !miaReplied) {
      pushMia(tripSummary(localTrip, lang));
    }
    setAiProposals(proposals);
    setAiSource(proposals.length ? source : null);
    setAiBusy(false);
    if (!proposals.length && !miaReplied) {
      pushMia(lang === "pt"
        ? "Sem problema, estou aqui com você. Me conta do seu jeito pra onde quer ir e mais ou menos quando — ou toque nas opções grandes aqui embaixo, um passo de cada vez."
        : lang === "es"
          ? "Sin problema, estoy aquí con usted. Dígame a dónde quiere ir y más o menos cuándo, o toque las opciones grandes de abajo, paso a paso."
          : "No problem, I am right here with you. Tell me where you want to go and roughly when, or tap the big options below, one step at a time.");
    }
  };

  /* Próximo passo ainda não preenchido — a máquina do fluxo guiado.
     Depois de confirmar o que a IA entendeu, o Terminal AVANÇA para
     cá (antes ficava parado no Passo 1: bug relatado pelo Michel em
     2026-12-09 com "quero viajar para São Paulo saindo de Newark").
     Cidade com mais de um aeroporto (São Paulo GRU/CGH) não é
     chutada: abre a escolha de aeroporto e só então vai às datas. */
  const advanceToNextUnfilled = (eff: {
    originIata: string; originQuery: string; destIata: string; destQuery: string;
    confirmedKeys: Set<string>; tripType?: string;
  }) => {
    const go = (next: FlowStep) => { setStep(next); speak(stepPromptText(next)); };
    if (!eff.originIata) {
      const r = eff.originQuery ? resolveSpokenAirports([eff.originQuery]) : null;
      setStep("ask_origin");
      if (r?.kind === "ambiguous") enterDisambiguation("ask_origin", r.cityLabel, r.options);
      else speak(stepPromptText("ask_origin"));
      return;
    }
    if (!eff.destIata) {
      const r = eff.destQuery ? resolveSpokenAirports([eff.destQuery]) : null;
      setStep("destination");
      if (r?.kind === "ambiguous") enterDisambiguation("destination", r.cityLabel, r.options);
      else speak(stepPromptText("destination"));
      return;
    }
    if (!travelDate) return go("dates");
    if (!eff.confirmedKeys.has("passengers")) return go("ask_passengers");
    if (!eff.confirmedKeys.has("cabinClass")) return go("ask_class");
    if (!eff.confirmedKeys.has("tripType")) return go("ask_return_intention");
    if ((eff.tripType || tripType) === "round-trip" && !returnDate) return go("return_date");
    return go("ask_multi_intention");
  };

  const confirmProposal = (proposal: SeniorProposal) => {
    // Estado efetivo já incluindo esta confirmação (setState é async).
    let effOriginIata = originIata, effOriginQuery = originQuery;
    let effDestIata = destIata, effDestQuery = destQuery;
    if (proposal.kind === "need") {
      setConfirmedNeeds((prev) => prev.some((n) => n.kind === proposal.key) ? prev : [...prev, { kind: proposal.key, label: proposal.label, evidence: proposal.evidence }]);
    } else {
      setConfirmedFields((prev) => [...prev.filter((f) => f.key !== proposal.key), { key: proposal.key, label: proposal.label }]);
      const v = proposal.value || "";
      if (proposal.key === "origin" || proposal.key === "destination") {
        // Valor pode vir "EWR", "Newark (EWR)" ou só a cidade ambígua
        // ("São Paulo") — IATA só quando resolvido com certeza.
        const iata = resolveAirportCode(v) || (/^[A-Z]{3}$/.test(v) ? v : "");
        const label = iata && !v.includes("(") && v !== iata ? `${v} (${iata})` : v;
        if (proposal.key === "origin") { effOriginQuery = label; effOriginIata = iata; setOriginQuery(label); setOriginIata(iata); }
        else { effDestQuery = label; effDestIata = iata; setDestQuery(label); setDestIata(iata); }
      }
      if (proposal.key === "passengers") setAdults(Math.max(1, Math.min(9, Number(v) || 1)));
      if (proposal.key === "cabinClass") setCabinClass(v);
      if (proposal.key === "tripType") setTripType(v as "one-way" | "round-trip");
      // travelMonth stays a confirmed note until the client picks the day
      // in the guided calendar — never invent a day.
    }
    const remaining = aiProposals.filter((x) => x.id !== proposal.id);
    setAiProposals(remaining);
    // Confirmou a última: avança já para a próxima pergunta (datas,
    // escolha de aeroporto, viajantes…) em vez de ficar no início.
    if (remaining.length === 0) {
      setAiText("");
      const confirmedKeys = new Set(confirmedFields.map((f) => f.key));
      if (proposal.kind === "field") confirmedKeys.add(proposal.key);
      advanceToNextUnfilled({
        originIata: effOriginIata, originQuery: effOriginQuery,
        destIata: effDestIata, destQuery: effDestQuery, confirmedKeys,
        tripType: proposal.key === "tripType" ? (proposal.value || tripType) : tripType,
      });
    }
  };

  const rejectProposal = (proposal: SeniorProposal) => {
    const remaining = aiProposals.filter((x) => x.id !== proposal.id);
    setAiProposals(remaining);
    // Corrigiu o último item: vai direto ao passo que falta corrigir.
    if (remaining.length === 0 && (confirmedFields.length > 0 || confirmedNeeds.length > 0)) {
      setAiText("");
      advanceToNextUnfilled({
        originIata, originQuery, destIata, destQuery,
        confirmedKeys: new Set(confirmedFields.map((f) => f.key)),
      });
    }
  };
  const displayedFlights = React.useMemo(() => {
    if ((tripType === "round-trip" || tripType === "multi-city") && !selectedOutboundSlice) {
      const uniqueOutbounds = new Map();
      fetchedFlights.forEach(flight => {
        if (!flight.slices || flight.slices.length === 0) return;
        const slice0 = flight.slices[0];
        const key = slice0.segments.map((s:any)=>s.flightNumber).join('-') + slice0.departureTime;
        if (!uniqueOutbounds.has(key)) uniqueOutbounds.set(key, flight);
      });
      return Array.from(uniqueOutbounds.values());
    } else if ((tripType === "round-trip" || tripType === "multi-city") && selectedOutboundSlice) {
      const keySelected = selectedOutboundSlice.slices[0].segments.map((s:any)=>s.flightNumber).join('-') + selectedOutboundSlice.slices[0].departureTime;
      return fetchedFlights.filter(f => {
        if (!f.slices || f.slices.length === 0) return false;
        const k = f.slices[0].segments.map((s:any)=>s.flightNumber).join('-') + f.slices[0].departureTime;
        return k === keySelected;
      });
    }
    return fetchedFlights;
  }, [fetchedFlights, selectedOutboundSlice, tripType]);

  const handleSelectFlightOption = (flight: any) => {
    if ((tripType === "round-trip" || tripType === "multi-city") && flight.slices && flight.slices.length > 1 && !selectedOutboundSlice) {
       setSelectedOutboundSlice(flight); setOfferPage(0); speak(t.v_selectReturn as string);
    } else {
       setSelectedFlight(flight); setDetailStep(0); setStep("collect_details"); speak(t.v_askName as string);
    }
  };

  // Rodada 9: displaySliceTimes reescrito — causa raiz do bug crítico da
  // auditoria 29/nov/2026: lia `segment.departingAt` / `segment.arrivingAt`,
  // campos que NÃO existem (o schema FlightSegment expõe `departureTime` /
  // `arrivalTime`). Como o valor era undefined, o `safeDate` antigo caía
  // em `new Date()` e a tela mostrava a data de hoje e a hora atual como
  // se fossem o voo ("November 29, 2026", "00:51"). Agora: campos reais,
  // relógio de parede do voo (sem deslocamento de fuso), e horário
  // ausente/inválido renderiza "—" — nunca `new Date()`. A duração ISO
  // crua ("P1DT9H 42M") virou texto legível via formatIsoDuration. O
  // rótulo de paradas usa as chaves de locale (antes era PT fixo:
  // "1 Parada em Miami" com lang=en). `fallbackDate` é a data buscada
  // (ida/volta): se o segmento vier sem horário, a data da busca aparece
  // e a hora fica "—", em vez de inventar a data de hoje.
  const displaySliceTimes = (slice: any, segment1: any, segmentLast: any, isCompact?: boolean, fallbackDate?: string) => {
    if (!slice || !segment1 || !segmentLast) return null;

    const depTime = segment1.departureTime as string | undefined;
    const arrTime = segmentLast.arrivalTime as string | undefined;
    const dateLabel = depTime ? formatFlightDate(depTime, lang) : formatFlightDateOnly(fallbackDate, lang);
    const depLabel = formatFlightTime(depTime);
    const arrLabel = formatFlightTime(arrTime);

    const durationStr = formatIsoDuration(slice.duration, lang);
    const getCityName = (segNode: any) => segNode?.cityName || segNode?.name || segNode?.iataCode || "";
    const origCity = getCityName(segment1.origin) || segment1.originCity || (t.originFallback as string);
    const destCity = getCityName(segmentLast.destination) || segmentLast.destinationCity || (t.destFallback as string);
    const stopsCount = slice.segments.length > 1 ? slice.segments.length - 1 : 0;

    let stopsLabel = t.direct as string;
    if (stopsCount === 1) stopsLabel = (t.stop1 as any)(getCityName(slice.segments[0].destination) || slice.segments[0].destinationCity);
    else if (stopsCount > 1) stopsLabel = (t.stops as any)(stopsCount);

    return (
      <div className={`flex flex-col w-full ${isCompact ? 'mt-0' : 'mt-4'}`}>
        <p className="text-emerald-400 font-bold text-base mb-3 text-center sm:text-left bg-slate-900/50 py-2 px-3 rounded-xl inline-block w-fit max-w-full mx-auto sm:mx-0 shadow-inner border border-slate-700/50">
           📅 {dateLabel}
        </p>
        <div className="flex items-center justify-between gap-1 w-full min-w-0">
          <div className="shrink-0 text-center sm:text-left">
             <p className="text-xl sm:text-2xl font-black text-white whitespace-nowrap">{depLabel}</p>
             <p className="text-sm text-slate-300 font-bold mt-1 truncate max-w-[76px]" title={origCity}>{origCity}</p>
          </div>
          <div className="min-w-0 flex-1 flex flex-col items-center px-1">
             <p className="text-[10px] sm:text-xs text-slate-400 font-bold mb-1 uppercase tracking-wide whitespace-nowrap">{durationStr}</p>
             <div className="w-full h-[2px] bg-slate-600 relative rounded-full">
               <Plane className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-5 w-5 text-slate-500 bg-slate-800 px-1 rounded-full border border-slate-700" />
             </div>
             <p className={`text-[10px] sm:text-xs font-bold mt-2 px-2 py-0.5 rounded-md border text-center ${stopsCount > 0 ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'}`}>{stopsLabel}</p>
          </div>
          <div className="shrink-0 text-center sm:text-right">
             <p className="text-xl sm:text-2xl font-black text-white whitespace-nowrap">{arrLabel}</p>
             <p className="text-sm text-slate-300 font-bold mt-1 truncate max-w-[76px]" title={destCity}>{destCity}</p>
          </div>
        </div>
      </div>
    );
  };

  const answerRows: Array<{ label: string; value: string }> = [
    { label: STEP_LABELS[lang].ask_origin, value: originQuery || originIata || "" },
    { label: STEP_LABELS[lang].destination, value: destQuery || destIata || "" },
    { label: STEP_LABELS[lang].dates, value: travelDate ? formatFlightDateOnly(travelDate, lang) : "" },
    { label: STEP_LABELS[lang].return_date, value: returnDate ? formatFlightDateOnly(returnDate, lang) : "" },
    { label: STEP_LABELS[lang].ask_passengers, value: `${adults + children + infants}` },
    { label: STEP_LABELS[lang].ask_class, value: cabinClass === "first" ? (t.first as string) : cabinClass === "business" ? (t.business as string) : cabinClass === "premium_economy" ? (t.premiumEconomy as string) : (t.economy as string) },
  ];

  // MIA Sênior completa: supervisão do processo inteiro + ajudas faladas.
  const supervision = supervisionStages({
    tripUnderstood: tripConfirmed || (!!originIata && !!destIata),
    namesConfirmed: nameDocConfirmed,
    assistanceReviewed: assistanceReviewed || confirmedNeeds.length > 0,
    searching: step === "searching",
    optionsReady: fetchedFlights.length > 0,
    chosen: !!selectedFlight,
    passengerDataDone: !!firstName && !!lastName && !!dobDay && !!dobMonth && dobYear.length === 4,
    paymentDone: step === "checkout" && !!bookingData,
    confirmed: false,
  });
  const currentStage: SupervisionStage = supervision.find((x) => x.status === "current")?.stage || "before_flight";
  const lastMiaText = [...miaMessages].reverse().find((m) => m.role === "mia")?.text || "";
  const repeatLast = () => { if (!voiceOn) setVoiceOn(true); speak(lastMiaText || stepPromptText(step)); };
  const simplifyCurrent = () => {
    const msg = simplifyStep(currentStage, lang);
    setMiaMessages((prev) => [...prev.slice(-5), { role: "mia" as const, text: msg }]);
    if (!voiceOn) setVoiceOn(true);
    speak(msg);
  };
  const toggleAssistNeed = (kind: string, label: string) => {
    setAssistanceReviewed(true);
    setConfirmedNeeds((prev) =>
      prev.some((n) => n.kind === kind)
        ? prev.filter((n) => n.kind !== kind)
        : [...prev, { kind, label, evidence: lang === "pt" ? "tocado na tela" : lang === "es" ? "tocado en la pantalla" : "tapped on screen" }],
    );
  };
  const assistToggles: Array<{ kind: string; label: string }> = lang === "en"
    ? [
        { kind: "wheelchair_gate", label: "Wheelchair to the gate" },
        { kind: "wheelchair_seat", label: "Wheelchair to my seat" },
        { kind: "seat_aisle", label: "Aisle seat" },
        { kind: "seat_bathroom", label: "Seat near the bathroom" },
        { kind: "extra_time", label: "Extra time for connections" },
        { kind: "special_meal", label: "Special meal" },
        { kind: "visual", label: "I have low vision" },
        { kind: "hearing", label: "I am hard of hearing" },
      ]
    : lang === "es"
      ? [
          { kind: "wheelchair_gate", label: "Silla de ruedas hasta la puerta" },
          { kind: "wheelchair_seat", label: "Silla de ruedas hasta mi asiento" },
          { kind: "seat_aisle", label: "Asiento en el pasillo" },
          { kind: "seat_bathroom", label: "Asiento cerca del baño" },
          { kind: "extra_time", label: "Más tiempo en las conexiones" },
          { kind: "special_meal", label: "Comida especial" },
          { kind: "visual", label: "Veo con dificultad" },
          { kind: "hearing", label: "Oigo con dificultad" },
        ]
      : [
          { kind: "wheelchair_gate", label: "Cadeira de rodas até o portão" },
          { kind: "wheelchair_seat", label: "Cadeira de rodas até meu assento" },
          { kind: "seat_aisle", label: "Assento no corredor" },
          { kind: "seat_bathroom", label: "Assento perto do banheiro" },
          { kind: "extra_time", label: "Mais tempo nas conexões" },
          { kind: "special_meal", label: "Refeição especial" },
          { kind: "visual", label: "Enxergo com dificuldade" },
          { kind: "hearing", label: "Ouço com dificuldade" },
        ];
  // Usar os trechos entendidos no fluxo guiado (cidades já resolvidas;
  // datas/ano sempre confirmados no calendário — nada inventado).
  const useAssistTrip = () => {
    if (!assistTrip || !assistTrip.legs.length) return;
    setTripConfirmed(true);
    const first = assistTrip.legs[0];
    if (first.originIata) { setOriginIata(first.originIata); setOriginQuery(`${first.originCity} (${first.originIata})`); }
    else setOriginQuery(first.originCity);
    if (first.destIata) { setDestIata(first.destIata); setDestQuery(`${first.destCity} (${first.destIata})`); }
    else setDestQuery(first.destCity);
    if (assistTrip.legs.length >= 2) setTripType("multi-city");
    const msg = nextMissingQuestion(assistTrip, lang)
      || (lang === "pt" ? "Perfeito. Agora confirme as datas no calendário, com o ano, e eu busco as opções." : lang === "es" ? "Perfecto. Ahora confirme las fechas en el calendario, con el año, y busco las opciones." : "Perfect. Now confirm the dates on the calendar, with the year, and I will search the options.");
    setMiaMessages((prev) => [...prev.slice(-5), { role: "mia" as const, text: msg }]);
    speak(msg);
    setStep(first.originIata && first.destIata ? "dates" : first.originIata ? "destination" : "ask_origin");
  };
  // MIA explica as opções e lê as condições em palavras simples.
  const explainOffers = () => {
    const offers = displayedFlights.slice(offerPage * 3, offerPage * 3 + 3).map((flight: any) => {
      const slice = flight.slices?.[0];
      const segs = slice?.segments || [];
      let longestWait: number | null = null;
      for (let i = 0; i < segs.length - 1; i += 1) {
        const a = new Date(segs[i].arrivalTime).getTime();
        const b = new Date(segs[i + 1].departureTime).getTime();
        if (!Number.isNaN(a) && !Number.isNaN(b)) longestWait = Math.max(longestWait || 0, Math.round((b - a) / 60000));
      }
      const checked = (flight.passengers || []).some((pax: any) =>
        (pax.baggages || []).some((b: any) => b.type === "checked" && (b.quantity || 0) > 0));
      return {
        priceTotal: Number.isFinite(Number(flight.price)) ? Number(flight.price) : null,
        currency: flight.currency || "US$",
        stops: Math.max(0, segs.length - 1),
        longestWaitMinutes: longestWait,
        arrivalTime: segs.length ? formatFlightTime(segs[segs.length - 1].arrivalTime) : null,
        checkedBag: flight.passengers?.length ? checked : null,
      };
    });
    const hasWheelchair = confirmedNeeds.some((n) => n.kind.startsWith("wheelchair"));
    const msg = `${plainCompareOffers(offers, lang)} ${connectionExplainer(lang, hasWheelchair)}`;
    setMiaMessages((prev) => [...prev.slice(-5), { role: "mia" as const, text: msg }]);
    if (!voiceOn) setVoiceOn(true);
    speak(msg);
  };
  const readConditions = () => {
    const separate = assistTrip?.legs.some((l) => l.separateTicket);
    const parts = [
      lang === "pt" ? "Resumo das condições, em palavras simples:" : lang === "es" ? "Resumen de las condiciones, en palabras simples:" : "Conditions summary, in plain words:",
      lang === "pt" ? "O preço mostrado é o total da opção escolhida; a taxa de serviço da agência, quando houver, é informada antes do pagamento." : lang === "es" ? "El precio mostrado es el total de la opción elegida; la tarifa de servicio de la agencia, si la hay, se informa antes del pago." : "The price shown is the total for the chosen option; any agency service fee is stated before payment.",
      separate ? separateTicketWarning(lang) : "",
      confirmedNeeds.length ? assistanceHonestNote(lang) : "",
      beforeFlightChecklist(lang),
    ].filter(Boolean);
    const msg = parts.join(" ");
    setMiaMessages((prev) => [...prev.slice(-5), { role: "mia" as const, text: msg }]);
    if (!voiceOn) setVoiceOn(true);
    speak(msg);
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-slate-900 font-sans selection:bg-blue-500/30">
      {/* Slim top bar — brand, progress, language, text size, panels, exit */}
      <header className="z-50 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-800 bg-slate-950/90 px-3 py-2 sm:px-4">
        <div className="flex items-baseline gap-2">
          <h1 className="text-lg font-extrabold tracking-tight text-white">Michels Travel</h1>
          <p className="text-sm font-semibold text-blue-300">Senior Express</p>
        </div>
        <div className="order-3 flex w-full items-center gap-2 lg:order-none lg:w-auto lg:flex-1 lg:px-4">
          {canGoBack ? (
            <button onClick={goBack} className="flex min-h-11 shrink-0 items-center gap-1 rounded-[5px] border border-slate-600 bg-slate-800 px-3 text-base font-bold text-white hover:bg-slate-700">
              ← {t.back as string}
            </button>
          ) : null}
          <p className="shrink-0 text-base font-bold text-white">
            {(t.stepOf as any)(stepNumber)} — {STEP_LABELS[lang][step]}
          </p>
          <div className="h-2 min-w-16 flex-1 overflow-hidden rounded-full bg-slate-800" role="progressbar" aria-valuenow={stepNumber} aria-valuemin={1} aria-valuemax={13} aria-label={(t.stepOf as any)(stepNumber)}>
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(stepNumber / 13) * 100}%` }} />
          </div>
        </div>
        <div className="order-2 flex w-full items-center justify-between gap-1 lg:order-none lg:ml-auto lg:w-auto lg:justify-end lg:gap-1.5">
          <button onClick={() => setShowLeftPanel((v) => !v)} aria-pressed={showLeftPanel} aria-label={lang === "pt" ? "Progresso e respostas" : lang === "es" ? "Progreso y respuestas" : "Progress and answers"}
            className={`flex min-h-11 items-center gap-1 rounded-[5px] border px-2 text-sm font-bold sm:px-2.5 ${showLeftPanel ? "border-blue-500 bg-blue-600 text-white" : "border-slate-700 bg-slate-800 text-slate-200"}`}>
            <PanelLeft className="h-5 w-5" aria-hidden /><span className="hidden xl:inline">{lang === "pt" ? "Progresso" : lang === "es" ? "Progreso" : "Progress"}</span>
          </button>
          <button onClick={() => setShowRightPanel((v) => !v)} aria-pressed={showRightPanel} aria-label={lang === "pt" ? "Voz e ajuda" : lang === "es" ? "Voz y ayuda" : "Voice and help"}
            className={`flex min-h-11 items-center gap-1 rounded-[5px] border px-2 text-sm font-bold sm:px-2.5 ${showRightPanel ? "border-blue-500 bg-blue-600 text-white" : "border-slate-700 bg-slate-800 text-slate-200"}`}>
            <PanelRight className="h-5 w-5" aria-hidden /><span className="hidden xl:inline">{lang === "pt" ? "Voz e ajuda" : lang === "es" ? "Voz y ayuda" : "Voice and help"}</span>
          </button>
          <div className="flex items-center" role="group" aria-label={lang === "pt" ? "Tamanho do texto" : lang === "es" ? "Tamaño del texto" : "Text size"}>
            {[1, 1.125, 1.25].map((scale, i) => (
              <button key={scale} onClick={() => setFontScale(scale)} aria-pressed={fontScale === scale}
                className={`min-h-11 min-w-8 border px-0.5 font-bold sm:min-w-10 sm:px-1 ${i === 0 ? "rounded-l-[5px]" : ""} ${i === 2 ? "rounded-r-[5px]" : ""} ${fontScale === scale ? "border-blue-500 bg-blue-600 text-white" : "border-slate-700 bg-slate-800 text-slate-200"}`}
                style={{ fontSize: `${14 + i * 3}px` }}>A</button>
            ))}
          </div>
          {(['pt','en','es'] as Lang[]).map(l => (
            <button key={l} onClick={() => setGlobalLang(l)} aria-pressed={lang === l} className={`min-h-11 rounded-[5px] border px-2 text-sm font-bold uppercase sm:px-2.5 ${
              lang === l ? 'bg-blue-600 text-white border-blue-500' : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
            }`}>{l.toUpperCase()}</button>
          ))}
          {step !== "greeting" && (
            <Button onClick={handleExit} className="min-h-11 rounded-[5px] border border-slate-700 bg-slate-800 px-2 text-sm font-bold text-white hover:bg-slate-700 sm:px-3 sm:text-base">
              {t.exit as string}
            </Button>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* Left panel: progress + answers + seller summary (collapsible) */}
        {showLeftPanel && (
          <aside className="shrink-0 space-y-3 border-b border-slate-800 bg-slate-950/60 p-3 lg:w-[205px] lg:overflow-y-auto lg:border-b-0 lg:border-r xl:w-[250px]" aria-label={lang === "pt" ? "Progresso e suas respostas" : lang === "es" ? "Progreso y sus respuestas" : "Progress and your answers"}>
            {/* MIA Sênior completa: supervisão do processo inteiro */}
            <section aria-label={lang === "pt" ? "A MIA está cuidando de você" : lang === "es" ? "MIA le está cuidando" : "MIA is looking after you"}>
              <h2 className="text-sm font-black uppercase tracking-widest text-blue-300">
                {lang === "pt" ? "A MIA está cuidando de você" : lang === "es" ? "MIA le está cuidando" : "MIA is looking after you"}
              </h2>
              <ol className="mt-2 grid grid-cols-2 gap-1 lg:grid-cols-1">
                {supervision.map(({ stage, status }, i) => (
                  <li key={stage} aria-current={status === "current" ? "step" : undefined}
                    className={`flex items-center gap-2 rounded-[5px] px-2 py-1.5 text-base ${status === "current" ? "bg-blue-600/30 font-bold text-white" : status === "done" ? "text-emerald-300" : "text-slate-400"}`}>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-black tabular-nums">
                      {status === "done" ? "✓" : i + 1}
                    </span>
                    {SUPERVISION_LABELS[lang][stage]}
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {lang === "pt" ? "Uma etapa de cada vez. Nada avança sem você confirmar." : lang === "es" ? "Una etapa a la vez. Nada avanza sin su confirmación." : "One stage at a time. Nothing moves forward without your confirmation."}
              </p>
            </section>
            <section>
              <h2 className="text-sm font-black uppercase tracking-widest text-slate-300">{lang === "pt" ? "Progresso" : lang === "es" ? "Progreso" : "Progress"}</h2>
              <ol className="mt-2 grid grid-cols-2 gap-1 lg:grid-cols-1">
                {STEP_ORDER.map((sKey, i) => (
                  <li key={sKey} className={`flex items-center gap-2 rounded-[5px] px-2 py-1.5 text-base ${sKey === step ? "bg-blue-600/25 font-bold text-white" : i + 1 < stepNumber ? "text-emerald-300" : "text-slate-400"}`}>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-black tabular-nums">
                      {i + 1 < stepNumber ? "✓" : i + 1}
                    </span>
                    {STEP_LABELS[lang][sKey]}
                  </li>
                ))}
              </ol>
            </section>
            <section>
              <h2 className="text-sm font-black uppercase tracking-widest text-slate-300">{lang === "pt" ? "Suas respostas" : lang === "es" ? "Sus respuestas" : "Your answers"}</h2>
              <dl className="mt-2 space-y-1.5">
                {answerRows.map((row) => (
                  <div key={row.label} className="flex items-baseline justify-between gap-2 text-base">
                    <dt className="text-slate-400">{row.label}</dt>
                    <dd className="text-right font-bold text-white">{row.value || <span className="font-medium text-slate-500">{lang === "pt" ? "ainda não informado" : lang === "es" ? "aún no informado" : "not provided yet"}</span>}</dd>
                  </div>
                ))}
              </dl>
            </section>
            {(confirmedFields.length > 0 || confirmedNeeds.length > 0) && (
              <section className="rounded-[5px] border border-emerald-500/30 bg-emerald-500/10 p-3" aria-label={lang === "pt" ? "Resumo para o vendedor" : lang === "es" ? "Resumen para el vendedor" : "Summary for the seller"}>
                <h2 className="text-sm font-black uppercase tracking-widest text-emerald-200">{lang === "pt" ? "Resumo para o vendedor" : lang === "es" ? "Resumen para el vendedor" : "Summary for the seller"}</h2>
                <p className="mt-1 text-sm text-emerald-100/80">{lang === "pt" ? "Só entra aqui o que você confirmou." : lang === "es" ? "Solo entra aquí lo que usted confirmó." : "Only what you confirmed goes here."}</p>
                <ul className="mt-2 space-y-1.5 text-base text-white">
                  {confirmedFields.map((f) => <li key={f.key}>✓ {f.label}</li>)}
                  {confirmedNeeds.map((n) => <li key={n.kind}>✓ {n.label}</li>)}
                </ul>
              </section>
            )}
          </aside>
        )}

        {/* Center: one card, one question */}
        <main className="flex min-w-0 flex-1 flex-col items-center overflow-x-hidden overflow-y-auto px-3 py-2 sm:px-5 sm:py-3" style={{ zoom: fontScale } as React.CSSProperties}>
          {/* Part D: dynamic AI — tell it in your own words */}
          <section data-testid="senior-mia-panel" className="sticky top-0 z-20 mb-2 w-full max-w-3xl rounded-[10px] border border-blue-500/30 bg-slate-800/95 p-3 shadow-lg" aria-label={lang === "pt" ? "MIA — converse comigo" : lang === "es" ? "MIA — hable conmigo" : "MIA — talk with me"}>
            <label htmlFor="senior-ai-text" className="flex items-center gap-2 text-lg font-bold text-white">
              <Sparkles className="h-5 w-5 text-blue-300" aria-hidden />
              {lang === "pt" ? "MIA — converse comigo" : lang === "es" ? "MIA — hable conmigo" : "MIA — talk with me"}
            </label>
            <p className="mt-1 hidden text-base text-slate-300 sm:block">
              {lang === "pt"
                ? "Oi, sou a MIA. Me conta do seu jeito — por exemplo: “quero ir em março para São Paulo, com mala despachada”. Eu respondo aqui e confirmo com você antes de valer."
                : lang === "es"
                  ? "Hola, soy MIA. Cuénteme a su manera — por ejemplo: “quiero ir en marzo a São Paulo, con maleta facturada”. Le respondo aquí y confirmo con usted antes de que valga."
                  : "Hi, I am MIA. Tell me in your own words — for example: “I want to go to São Paulo in March, with a checked bag”. I reply here and confirm with you before anything counts."}
            </p>
            {miaMessages.length > 0 && (
              <div className="mt-2 max-h-44 space-y-1.5 overflow-y-auto pr-1" aria-live="polite" aria-label={lang === "pt" ? "Conversa com a MIA" : lang === "es" ? "Conversación con MIA" : "Conversation with MIA"}>
                {miaMessages.map((m, i) => (
                  <div key={i} className={m.role === "mia" ? "flex justify-start" : "flex justify-end"}>
                    <p className={m.role === "mia"
                      ? "max-w-[88%] rounded-[10px] rounded-bl-sm bg-blue-600/25 px-3 py-2 text-base font-medium leading-snug text-white"
                      : "max-w-[88%] rounded-[10px] rounded-br-sm bg-slate-700 px-3 py-2 text-base font-medium leading-snug text-slate-100"}>
                      {m.role === "mia" && <span className="mr-1.5 font-black text-blue-300">MIA</span>}
                      {m.text}
                    </p>
                  </div>
                ))}
                {aiBusy && <p className="text-base font-semibold text-slate-300">MIA…</p>}
              </div>
            )}
            <div className="mt-2 flex flex-row gap-2">
              <Input
                id="senior-ai-text"
                value={aiText}
                onChange={(e) => setAiText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") runDynamicAi(); }}
                placeholder={lang === "pt" ? "Fale com a MIA…" : lang === "es" ? "Hable con MIA…" : "Talk to MIA…"}
                className="min-h-12 min-w-0 flex-1 rounded-[5px] border-slate-600 bg-slate-900 text-lg text-white placeholder:text-slate-400 sm:min-h-14"
              />
              <Button onClick={runDynamicAi} disabled={aiBusy || !aiText.trim()}
                className="min-h-12 shrink-0 rounded-[5px] bg-blue-600 px-4 text-lg font-bold text-white hover:bg-blue-500 sm:min-h-14 sm:px-5">
                {aiBusy ? (lang === "pt" ? "MIA pensando…" : lang === "es" ? "MIA pensando…" : "MIA thinking…") : lang === "pt" ? "Enviar" : lang === "es" ? "Enviar" : "Send"}
              </Button>
            </div>
            {/* Repetir / Não entendi — grandes, sempre à mão */}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button onClick={repeatLast} className="flex min-h-14 items-center justify-center gap-2 rounded-[5px] border border-slate-600 bg-slate-800 px-3 text-lg font-bold text-white hover:bg-slate-700">
                <Volume2 className="h-6 w-6" aria-hidden /> {lang === "pt" ? "Repetir" : lang === "es" ? "Repetir" : "Repeat"}
              </button>
              <button onClick={simplifyCurrent} className="flex min-h-14 items-center justify-center gap-2 rounded-[5px] border border-amber-500/60 bg-amber-500/15 px-3 text-lg font-bold text-amber-100 hover:bg-amber-500/25">
                {lang === "pt" ? "Não entendi" : lang === "es" ? "No entendí" : "I don't understand"}
              </button>
            </div>
            {/* Resumo da viagem em trechos — confirmar antes de buscar */}
            {assistTrip && assistTrip.legs.length > 0 && (
              <div className="mt-3 rounded-[10px] border border-blue-500/40 bg-slate-900/80 p-3" aria-label={lang === "pt" ? "Entendi sua viagem" : lang === "es" ? "Entendí su viaje" : "I understood your trip"}>
                <p className="text-lg font-bold text-white">
                  {lang === "pt" ? "Entendi sua viagem" : lang === "es" ? "Entendí su viaje" : "I understood your trip"}
                  {tripConfirmed && <span className="ml-2 text-emerald-300">✓ {lang === "pt" ? "confirmado por você" : lang === "es" ? "confirmado por usted" : "confirmed by you"}</span>}
                </p>
                <ol className="mt-2 space-y-2">
                  {assistTrip.legs.map((leg, i) => (
                    <li key={i} className="rounded-[5px] border border-slate-700 bg-slate-800/70 p-3 text-base text-white">
                      <span className="font-black text-blue-300">{lang === "pt" ? "Trecho" : lang === "es" ? "Tramo" : "Leg"} {i + 1}:</span>{" "}
                      <span className="font-bold">{leg.originCity}{leg.originIata ? ` (${leg.originIata})` : ""}</span>
                      {" → "}
                      <span className="font-bold">{leg.destCity}{leg.destIata ? ` (${leg.destIata})` : ""}</span>
                      {leg.month ? <span className="text-slate-300"> · {leg.day ? `${leg.day} ` : ""}{lang === "en" ? "in" : "em"} {MONTH_LABEL[lang][leg.month]} ({lang === "pt" ? "ano: confirmar" : lang === "es" ? "año: confirmar" : "year: to confirm"})</span> : null}
                      {leg.stopoverDays ? <span className="text-slate-300"> · {lang === "pt" ? `ficando ${leg.stopoverDays} dias` : lang === "es" ? `quedándose ${leg.stopoverDays} días` : `staying ${leg.stopoverDays} days`}</span> : null}
                      {leg.separateTicket ? <span className="ml-1 font-bold text-amber-300">· {lang === "pt" ? "reserva separada" : lang === "es" ? "reserva separada" : "separate booking"}</span> : null}
                      {leg.groundNote ? <p className="mt-1 text-base text-blue-200">{leg.groundNote}</p> : null}
                    </li>
                  ))}
                </ol>
                {assistTrip.legs.some((l) => l.separateTicket) && (
                  <p className="mt-2 rounded-[5px] border border-amber-500/50 bg-amber-500/10 p-3 text-base font-semibold leading-relaxed text-amber-100">
                    ⚠ {separateTicketWarning(lang)}
                  </p>
                )}
                {nextMissingQuestion(assistTrip, lang) && (
                  <p className="mt-2 text-base font-semibold text-slate-200">{nextMissingQuestion(assistTrip, lang)}</p>
                )}
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button onClick={useAssistTrip} className="min-h-14 rounded-[5px] bg-emerald-600 px-4 text-lg font-bold text-white hover:bg-emerald-500">
                    ✓ {lang === "pt" ? "Está certo, usar estes trechos" : lang === "es" ? "Está bien, usar estos tramos" : "That's right, use these legs"}
                  </Button>
                  <Button onClick={() => { const msg = tripSummary(assistTrip, lang); if (!voiceOn) setVoiceOn(true); speak(msg); }} className="min-h-14 rounded-[5px] border border-slate-600 bg-slate-800 px-4 text-lg font-bold text-white hover:bg-slate-700">
                    <Volume2 className="mr-2 h-6 w-6" aria-hidden /> {lang === "pt" ? "Ouvir o resumo" : lang === "es" ? "Escuchar el resumen" : "Hear the summary"}
                  </Button>
                </div>
              </div>
            )}
            {aiProposals.length > 0 && (
              <div className="mt-3 space-y-2" role="group" aria-label={lang === "pt" ? "Confirme o que entendi" : lang === "es" ? "Confirme lo que entendí" : "Confirm what I understood"}>
                <p className="text-base font-bold text-white">
                  {plainConfirmation(aiProposals)}
                  <span className="ml-2 text-sm font-semibold text-slate-400">
                    ({aiSource === "ai" ? "MIA" : lang === "pt" ? "MIA — modo local" : "MIA — local mode"})
                  </span>
                </p>
                {aiProposals.map((proposal) => (
                  <div key={proposal.id} className="flex flex-col gap-2 rounded-[5px] border border-slate-600 bg-slate-900/80 p-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="text-lg font-bold text-white">{proposal.label}</p>
                      <p className="truncate text-sm text-slate-400">{lang === "pt" ? "Você disse" : lang === "es" ? "Usted dijo" : "You said"}: {proposal.evidence}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button onClick={() => confirmProposal(proposal)} className="min-h-12 rounded-[5px] bg-emerald-600 px-4 text-base font-bold text-white hover:bg-emerald-500">
                        ✓ {lang === "pt" ? "Confirmar" : lang === "es" ? "Confirmar" : "Confirm"}
                      </Button>
                      <Button onClick={() => rejectProposal(proposal)}
                        className="min-h-12 rounded-[5px] border border-slate-600 bg-slate-800 px-4 text-base font-bold text-white hover:bg-slate-700">
                        {lang === "pt" ? "Corrigir" : lang === "es" ? "Corregir" : "Fix"}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          <div className="flex w-full flex-1 flex-col items-center justify-start pt-2 sm:justify-center sm:pt-0">
        
         {step === "greeting" && (
           <div className="w-full max-w-2xl text-center space-y-4 sm:space-y-4 mt-senior-step">
             <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full border-2 border-blue-500/30 bg-blue-600/20 text-blue-400 shadow-lg sm:mb-3 sm:h-14 sm:w-14">
               <Plane className="h-8 w-8 sm:h-10 sm:w-10" />
             </div>
             <h2 className="text-[clamp(1.3rem,2.2vw,1.65rem)] font-bold text-white leading-tight">{t.routeReady as string}</h2>
             <p className="text-base sm:text-lg text-slate-300">{t.routeDesc as string}</p>
             <Button onClick={() => advanceToNextUnfilled({ originIata, originQuery, destIata, destQuery, confirmedKeys: new Set(confirmedFields.map((f) => f.key)) })} className="w-full min-h-14 text-lg sm:text-xl font-extrabold bg-emerald-500 hover:bg-emerald-400 text-white rounded-2xl mt-4 shadow-[0_0_40px_rgba(16,185,129,0.25)]">
               {t.startBuy as string} <ArrowRight className="ml-2 h-8 w-8 inline" />
             </Button>
           </div>
         )}
  
         {step === "ask_class" && (
           <div className="w-full max-w-3xl text-center space-y-4 mt-senior-step">
             <h2 className="text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight font-bold text-white mb-3">{t.chooseClass as string}</h2>
             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
               <Button onClick={() => { setCabinClass("economy"); setStep("ask_return_intention"); speak(t.v_askReturn as string); }} className="min-h-14 text-xl font-bold rounded-2xl bg-slate-800 hover:bg-blue-600 text-white border border-slate-700 shadow-md">{t.economy as string}</Button>
               <Button onClick={() => { setCabinClass("premium_economy"); setStep("ask_return_intention"); speak(t.v_askReturn as string); }} className="min-h-14 text-xl font-bold rounded-2xl bg-slate-800 hover:bg-emerald-600 text-white border border-slate-700 shadow-md">{t.premiumEconomy as string}</Button>
               <Button onClick={() => { setCabinClass("business"); setStep("ask_return_intention"); speak(t.v_askReturn as string); }} className="min-h-14 text-xl font-bold rounded-2xl bg-slate-800 hover:bg-purple-600 text-white border border-slate-700 shadow-md">{t.business as string}</Button>
               <Button onClick={() => { setCabinClass("first"); setStep("ask_return_intention"); speak(t.v_askReturn as string); }} className="min-h-14 text-xl font-bold rounded-2xl bg-slate-800 hover:bg-amber-600 text-white border border-slate-700 shadow-md">{t.first as string}</Button>
             </div>
           </div>
         )}

         {step === "ask_passengers" && (
           <div className="w-full max-w-3xl text-center space-y-4 mt-senior-step">
              <h2 className="text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight font-bold text-white mb-3">{t.howMany as string}</h2>
              
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                 {[
                   { label: t.adults, desc: t.adultsDesc, val: adults, setter: setAdults, min: 1, icon: <User className="h-8 w-8 text-blue-400" /> },
                   { label: t.children, desc: t.childrenDesc, val: children, setter: setChildren, min: 0, icon: <User className="h-6 w-6 text-emerald-400" /> },
                   { label: t.infants, desc: t.infantsDesc, val: infants, setter: setInfants, min: 0, icon: <User className="h-4 w-4 text-purple-400" /> }
                 ].map((p, i) => (
                   <div key={i} className="flex flex-col items-center gap-2 rounded-[10px] border border-slate-700 bg-slate-800 p-4 sm:p-5">
                      <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 sm:h-12 sm:w-12">
                        {p.icon}
                      </div>
                      <p className="text-2xl font-bold text-white leading-none">{p.label as string}</p>
                      <p className="text-slate-400 text-sm font-medium">{p.desc as string}</p>
                      
                      <div className="flex items-center gap-5 mt-3">
                        <Button 
                          onClick={() => p.setter(Math.max(p.min, p.val - 1))}
                          variant="ghost" 
                          className="w-12 h-12 rounded-full border-2 border-slate-600 text-white hover:bg-slate-700 text-3xl font-bold"
                        >-</Button>
                        <span className="text-4xl font-black text-white w-12 tabular-nums">{p.val}</span>
                        <Button 
                          onClick={() => p.setter(p.val + 1)}
                          variant="ghost" 
                          className="w-12 h-12 rounded-full border-2 border-slate-600 text-white hover:bg-slate-700 text-3xl font-bold"
                        >+</Button>
                      </div>
                   </div>
                 ))}
              </div>

              <div className="flex justify-center mt-5">
                 <Button 
                   onClick={() => setConfirmKind("passengers")}
                   className="min-h-14 px-8 text-lg sm:text-xl font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-full shadow-xl"
                 >
                   {t.continue as string} <ArrowRight className="ml-2 h-6 w-6 inline" />
                 </Button>
              </div>
           </div>
         )}

         {step === "ask_origin" && disambiguateState?.targetStep !== "ask_origin" && (
           <div className="w-full max-w-3xl text-center space-y-4 mt-senior-step">
             <h2 className="text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight font-bold text-white mb-4">{currentLeg > 1 ? (t.fromCityN as any)(currentLeg) : t.fromCity as string}</h2>
             <div className="relative">
                <Input value={originQuery} onChange={(e) => { setOriginQuery(e.target.value); setOriginIata(""); }} placeholder={t.originPH as string} className="h-14 text-lg sm:text-xl text-center rounded-2xl border-2 border-slate-600 bg-slate-800 text-white focus:border-blue-400" />
                {originResults.length > 0 && !originIata && (
                  <div className="absolute top-full left-0 right-0 mt-4 bg-slate-800 border-4 border-slate-600 rounded-[32px] overflow-hidden z-[100] shadow-2xl max-h-[50vh] overflow-y-auto">
                    {originResults.map((place) => (
                      <button key={place.id} onClick={() => handleOriginSelect(place)} className="w-full p-4 text-left hover:bg-slate-700 flex items-center gap-4 border-b border-slate-700 last:border-0 transition-colors">
                        <MapPin className="h-8 w-8 text-blue-400 shrink-0" />
                        <div>
                          <p className="text-2xl font-bold text-white">{place.cityName || place.name}</p>
                          <p className="text-lg text-slate-400">{place.countryName} ({place.iataCode})</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
             </div>
           </div>
         )}

         {step === "destination" && disambiguateState?.targetStep !== "destination" && (
           <div className="w-full max-w-3xl text-center space-y-4 mt-senior-step">
             <h2 className="text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight font-bold text-white mb-4">{currentLeg > 1 ? (t.toCityN as any)(currentLeg) : t.toCity as string}</h2>
             <div className="relative">
               <Input value={destQuery} onChange={(e) => { setDestQuery(e.target.value); setDestIata(""); }} placeholder={t.destPH as string} className="h-14 text-lg sm:text-xl text-center rounded-2xl border-2 border-slate-600 bg-slate-800 text-white focus:border-emerald-400" />
               {destResults.length > 0 && !destIata && (
                 <div className="absolute top-full left-0 right-0 mt-4 bg-slate-800 border-4 border-slate-600 rounded-[32px] overflow-hidden z-[100] shadow-2xl max-h-[50vh] overflow-y-auto">
                   {destResults.map((place) => (
                     <button key={place.id} onClick={() => handleDestSelect(place)} className="w-full p-4 text-left hover:bg-slate-700 flex items-center gap-4 border-b border-slate-700 last:border-0 transition-colors">
                       <MapPin className="h-8 w-8 text-emerald-400 shrink-0" />
                       <div>
                         <p className="text-2xl font-bold text-white">{place.cityName || place.name}</p>
                         <p className="text-lg text-slate-400">{place.countryName} ({place.iataCode})</p>
                       </div>
                     </button>
                   ))}
                 </div>
               )}
             </div>
           </div>
         )}

         {disambiguateState && step === disambiguateState.targetStep && (
           <div className="w-full max-w-3xl text-center space-y-4 mt-senior-step">
             <h2 className="text-[clamp(1.3rem,2.2vw,1.65rem)] leading-tight font-bold text-white leading-tight">
               {disambiguateState.cityLabel} {lang === "pt" ? "tem mais de um aeroporto. Qual você prefere?" : lang === "es" ? "tiene más de un aeropuerto. ¿Cuál prefieres?" : "has more than one airport. Which one do you prefer?"}
             </h2>
             <div className="grid grid-cols-1 gap-4">
               {disambiguateState.options.map((opt) => {
                 const isRecommended = disambiguateState.recommendedOption?.iataCode === opt.iataCode;
                 const label = disambiguateState.recommendedOption
                   ? isRecommended
                     ? `${lang === "pt" ? "Sim, " : lang === "es" ? "Sí, " : "Yes, "}${shortAirportLabel(opt)} (${opt.iataCode})`
                     : disambiguateState.options.length === 2
                       ? `${lang === "pt" ? "Não, " : lang === "es" ? "No, " : "No, "}${shortAirportLabel(opt)} (${opt.iataCode})`
                       : `${shortAirportLabel(opt)} (${opt.iataCode})`
                   : `${shortAirportLabel(opt)} (${opt.iataCode})`;
                 return (
                   <Button
                     key={opt.id}
                     onClick={() => {
                       const target = disambiguateState.targetStep;
                       setDisambiguateState(null);
                       setConfusionCounter(0);
                       if (target === "ask_origin") handleOriginSelect(opt);
                       else handleDestSelect(opt);
                     }}
                     className={`min-h-[56px] h-auto py-4 px-6 text-xl sm:text-2xl font-extrabold rounded-[10px] shadow-xl ${isRecommended ? "bg-emerald-600 hover:bg-emerald-500 text-white" : "bg-slate-800 hover:bg-slate-700 text-white border border-slate-600"}`}
                   >
                     {label}
                   </Button>
                 );
               })}
             </div>
             {disambiguateState.silenceCount >= 2 && (
               <p className="text-lg sm:text-2xl text-slate-400">
                 {lang === "pt" ? "Prefere falar com uma pessoa? " : lang === "es" ? "¿Prefieres hablar con una persona? " : "Prefer to talk to a person? "}
                 <a href={whatsappHref} target="_blank" rel="noreferrer" className="font-bold text-emerald-400 hover:text-emerald-300 underline">
                   {AGENCY_WHATSAPP_DISPLAY}
                 </a>
               </p>
             )}
           </div>
         )}

         {step === "dates" && (
           <div className="w-full max-w-3xl text-center space-y-4 mt-senior-step">
             <h2 className="text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight font-bold text-white mb-3">{currentLeg > 1 ? (t.dateN as any)(currentLeg) : t.dateIda as string}</h2>
             <SeniorDateInput value={travelDate} onChange={setTravelDate} lang={lang} labels={{ day: t.day as string, month: t.month as string, year: t.year as string, calendarBtn: t.calendarBtn as string, hint: t.dateHint as string, invalid: t.dateInvalid as string }} />
             <Button onClick={() => { if (travelDate) setConfirmKind("dates"); }} disabled={!travelDate} className="h-14 px-10 text-xl font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-full shadow-lg">
               {t.continue as string} <ArrowRight className="ml-2 h-6 w-6 inline" />
             </Button>
           </div>
         )}

         {step === "ask_return_intention" && (
           <div className="w-full max-w-3xl text-center space-y-4 mt-senior-step">
             <h2 className="text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight font-bold text-white mb-3">{t.wantReturn as string}</h2>
             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
               <Button onClick={() => { setTripType("round-trip"); setStep("return_date"); speak(t.v_yesReturn as string); }} className="min-h-14 text-xl font-bold rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-md">{t.yesReturn as string}</Button>
               <Button onClick={() => { setTripType("one-way"); setStep("ask_multi_intention"); speak(t.v_noReturn as string); }} className="min-h-14 text-xl font-bold rounded-2xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 shadow-md">{t.noReturn as string}</Button>
             </div>
           </div>
         )}

         {step === "return_date" && (
           <div className="w-full max-w-3xl text-center space-y-4 mt-senior-step">
             <h2 className="text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight font-bold text-white mb-3">{t.returnDate as string}</h2>
             <SeniorDateInput value={returnDate} onChange={setReturnDate} lang={lang} labels={{ day: t.day as string, month: t.month as string, year: t.year as string, calendarBtn: t.calendarBtn as string, hint: t.dateHint as string, invalid: t.dateInvalid as string }} />
             <Button onClick={() => { if (returnDate) setConfirmKind("return_date"); }} disabled={!returnDate} className="h-14 px-10 text-xl font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-full shadow-lg">
               {t.continue as string} <ArrowRight className="ml-2 h-6 w-6 inline" />
             </Button>
           </div>
         )}

         {step === "ask_multi_intention" && (
            <div className="w-full max-w-3xl text-center space-y-4 mt-senior-step">
             <h2 className="text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight font-bold text-white mb-3">{(t.multiQ as any)(destIata)}</h2>
             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
               <Button onClick={() => { setTripType("multi-city"); setLegs(prev => [...prev, { originQuery, originIata, destQuery, destIata, travelDate }]); setCurrentLeg(c => c + 1); setStep("destination"); setOriginIata(destIata); setOriginQuery(destQuery); setDestIata(""); setDestQuery(""); setTravelDate(""); speak((t.v_multiNext as any)(destIata)); }} className="min-h-14 text-xl font-bold rounded-2xl bg-purple-600 hover:bg-purple-500 text-white shadow-md">{t.yesMulti as string}</Button>
               <Button onClick={() => { if (currentLeg > 1) setLegs(prev => [...prev, { originQuery, originIata, destQuery, destIata, travelDate }]); handleSearchFlights(); }} className="min-h-14 text-xl font-bold rounded-2xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 shadow-md">{t.noMulti as string}</Button>
             </div>
           </div>
         )}

         {step === "searching" && (
           <div className="w-full max-w-2xl text-center space-y-4 mt-senior-step">
             <div className="relative h-28 w-28 sm:h-36 sm:w-36 mx-auto flex items-center justify-center">
               <Plane className="h-12 w-12 sm:h-16 sm:w-16 text-blue-400 animate-pulse" />
             </div>
             <h2 className="text-[clamp(1.3rem,2.2vw,1.65rem)] leading-tight font-bold text-white">{t.searching as string}</h2>
             <p className="text-lg sm:text-2xl text-slate-400">{t.searchDesc as string}</p>
           </div>
         )}

         {step === "search_error" && (
           <div className="w-full max-w-2xl text-center space-y-4 mt-senior-step">
             <h2 className="text-[clamp(1.3rem,2.2vw,1.65rem)] leading-tight font-bold text-white leading-tight">{searchErrorMsg || (t.v_providerError as string)}</h2>
             <Button onClick={handleSearchFlights} className="min-h-[56px] h-auto py-4 px-10 text-2xl font-extrabold bg-blue-600 hover:bg-blue-500 text-white rounded-2xl shadow-xl">
               {t.retrySearchBtn as string}
             </Button>
             <p className="text-lg sm:text-2xl text-slate-400">
               <a href={whatsappHref} target="_blank" rel="noreferrer" className="font-bold text-emerald-400 hover:text-emerald-300 underline">
                 {AGENCY_WHATSAPP_DISPLAY}
               </a>
             </p>
           </div>
         )}

         {step === "offer" && fetchedFlights.length > 0 && (
           <div className="w-full min-w-0 text-center space-y-4 mt-senior-step pb-4">
             <h2 className="text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight font-bold text-white mb-3">
               {(tripType === "round-trip" || tripType === "multi-city") && !selectedOutboundSlice ? t.chooseOutbound as string : (tripType === "round-trip" || tripType === "multi-city") && selectedOutboundSlice ? t.chooseReturn as string : t.chooseFlight as string}
             </h2>
            <div className="mx-auto mb-3 grid max-w-2xl grid-cols-1 gap-2 sm:grid-cols-2">
              <Button onClick={explainOffers} className="min-h-14 rounded-[5px] bg-blue-600 px-4 text-lg font-bold text-white hover:bg-blue-500">
                <Volume2 className="mr-2 h-6 w-6" aria-hidden /> {lang === "pt" ? "MIA, explica as opções" : lang === "es" ? "MIA, explica las opciones" : "MIA, explain the options"}
              </Button>
              <Button onClick={readConditions} className="min-h-14 rounded-[5px] border border-slate-600 bg-slate-800 px-4 text-lg font-bold text-white hover:bg-slate-700">
                {lang === "pt" ? "Ler as condições p/ mim" : lang === "es" ? "Leer las condiciones" : "Read the conditions to me"}
              </Button>
            </div>

             {selectedOutboundSlice && (
                <div className="bg-slate-800/90 border-2 border-blue-500 rounded-[16px] p-4 mb-6 text-left shadow-2xl relative animate-in fade-in duration-500">
                   <div className="absolute top-0 right-0 bg-blue-500 text-white rounded-bl-2xl px-6 py-2 font-bold text-sm uppercase tracking-wider">{t.outboundDone as string}</div>
                   <div className="flex flex-col md:flex-row gap-5 items-center mt-2">
                      <div className="flex-1 w-full bg-slate-900/50 p-4 rounded-3xl border border-slate-700/50 shadow-inner">
                         {displaySliceTimes(selectedOutboundSlice.slices[0], selectedOutboundSlice.slices[0].segments[0], selectedOutboundSlice.slices[0].segments[selectedOutboundSlice.slices[0].segments.length - 1], true, travelDate)}
                      </div>
                      <div className="text-center md:text-right md:border-l-2 border-slate-700 md:pl-8">
                         <p className="text-slate-400 font-medium">{t.estTotal as string}</p>
                         <p className="text-blue-400 font-black text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight capitalize">{selectedOutboundSlice.currency} {selectedOutboundSlice.price}</p>
                      </div>
                   </div>
                </div>
             )}
             
             <div className="grid grid-cols-1 gap-4 text-left xl:grid-cols-2 min-[1700px]:grid-cols-3">
               {displayedFlights.slice(offerPage * 3, (offerPage + 1) * 3).map((flight: any, idx: number) => {
                 const sliceIndex = ((tripType === "round-trip" || tripType === "multi-city") && selectedOutboundSlice) ? 1 : 0;
                 const activeSlice = flight.slices?.[sliceIndex];
                 if (!activeSlice) return null;
                 return (
                   <div key={flight.id || idx} className="bg-slate-800 flex min-w-0 flex-col rounded-[24px] p-4 border-2 border-emerald-500 shadow-xl relative overflow-hidden sm:p-5">
                     <div className="flex justify-between items-start gap-3">
                       <div className="min-w-0">
                         <p className="text-base text-slate-400 font-medium">{t.airline as string}</p>
                         <p className="text-2xl font-extrabold text-white mt-1 capitalize truncate">{flight.airline}</p>
                       </div>
                       {flight.logoUrl && <img src={flight.logoUrl} className="h-10 w-10 shrink-0 bg-white rounded-xl p-1 shadow-sm" alt="Logo" />}
                     </div>
                     <div className="bg-slate-900/30 -mx-4 px-4 py-2 border-y border-slate-700/50 my-4 sm:-mx-5 sm:px-5">
                        {displaySliceTimes(activeSlice, activeSlice.segments[0], activeSlice.segments[activeSlice.segments.length-1], false, sliceIndex === 1 ? returnDate : travelDate)}
                     </div>
                     <div className="mb-3">
                       <p className="text-base text-slate-400 font-medium">{t.price as string}</p>
                       <p className="text-2xl font-extrabold text-emerald-400 break-words sm:text-3xl">{flight.currency} {flight.price}</p>
                     </div>
                     <div className="bg-slate-900 rounded-2xl p-3 flex-1 min-w-0 border border-slate-700 shadow-inner mb-3">
                        <FlightBaggageHighlights flight={flight} />
                     </div>
                     <Button onClick={() => handleSelectFlightOption(flight)} className="w-full min-h-14 text-lg font-extrabold bg-emerald-500 hover:bg-emerald-400 text-white rounded-2xl shadow-xl">
                       {(!selectedOutboundSlice && (tripType === "round-trip" || tripType === "multi-city")) ? t.selectGo as string : t.buyFlight as string} <ArrowRight className="ml-2 h-6 w-6 inline" />
                     </Button>
                   </div>
                 );
               })}
             </div>
             
             {displayedFlights.length > (offerPage + 1) * 3 && (
               <Button onClick={() => { setOfferPage(p => p + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="h-14 px-10 text-xl font-bold rounded-full bg-slate-700 text-white hover:bg-slate-600 shadow-xl">
                 {t.moreFlights(displayedFlights.length - (offerPage + 1) * 3)} <ArrowRight className="ml-2 h-6 w-6 inline" />
               </Button>
             )}
           </div>
         )}

         {step === "collect_details" && (() => {
           // Uma pergunta por cartão (flashcard sênior): nome,
           // nascimento, telefone, e-mail, sexo, conferir documento.
           // Login obrigatório também no sênior: aviso ANTES de coletar
           // dados; o gate do servidor continua valendo na compra.
           const detailTitles = lang === "en"
             ? ["What is your full name?", "What is your date of birth?", "What is your phone number?", "What is your email?", "How should we register you?", "Check your name against your document"]
             : lang === "es"
               ? ["¿Cuál es su nombre completo?", "¿Cuál es su fecha de nacimiento?", "¿Cuál es su teléfono?", "¿Cuál es su correo?", "¿Cómo lo registramos?", "Verifique su nombre con su documento"]
               : ["Qual é o seu nome completo?", "Qual é a sua data de nascimento?", "Qual é o seu telefone?", "Qual é o seu e-mail?", "Como registramos você?", "Confira seu nome com o documento"];
           const detailValid = [
             !!firstName.trim() && !!lastName.trim(),
             !!dobDay && !!dobMonth && dobYear.length === 4,
             phoneNumber.replace(/\D/g, "").length >= 7,
             /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim()),
             !!gender,
             nameDocConfirmed,
           ];
           const lastDetail = detailTitles.length - 1;
           const nextDetail = () => {
             if (detailStep < lastDetail) {
               const n = detailStep + 1;
               setDetailStep(n);
               speak(detailTitles[n]);
             }
           };
           return (
           <div className="w-full max-w-3xl mt-senior-step pb-4" data-testid="senior-collect-details">
             <div className="flex justify-center mb-3">
               <div className="h-14 w-14 bg-blue-600/20 text-blue-400 rounded-full flex items-center justify-center border-4 border-blue-500/30 shadow-lg">
                 <User className="h-10 w-10" />
               </div>
             </div>
             {!authLoading && !isAuthenticated && (
               <div className="mb-4 rounded-[10px] border border-amber-500/50 bg-amber-500/10 p-4 text-center" role="note">
                 <p className="text-lg font-bold text-amber-100">
                   {lang === "pt" ? "Para comprar, é preciso entrar na sua conta e completar o cadastro (e-mail, telefone e endereço)." : lang === "es" ? "Para comprar, debe entrar en su cuenta y completar el registro (correo, teléfono y dirección)." : "To buy, you need to sign in and complete your registration (email, phone and address)."}
                 </p>
                 <Button onClick={() => setLocation("/profile")} className="mt-3 min-h-14 rounded-[5px] bg-amber-500 px-5 text-lg font-bold text-slate-950 hover:bg-amber-400">
                   {lang === "pt" ? "Entrar / completar cadastro" : lang === "es" ? "Entrar / completar registro" : "Sign in / complete registration"}
                 </Button>
               </div>
             )}
             <p className="text-center text-base font-bold text-blue-300">
               {lang === "pt" ? `Pergunta ${detailStep + 1} de ${detailTitles.length}` : lang === "es" ? `Pregunta ${detailStep + 1} de ${detailTitles.length}` : `Question ${detailStep + 1} of ${detailTitles.length}`}
             </p>
             <h2 className="text-[clamp(1.3rem,2.2vw,1.65rem)] leading-tight font-bold text-white mb-4 mt-2 text-center">{detailTitles[detailStep]}</h2>
             <div className="flex flex-col gap-4 bg-slate-800/50 p-4 sm:p-6 rounded-[16px] border border-slate-700 shadow-xl">
               {detailStep === 0 && (
                 <div className="grid grid-cols-1 gap-4">
                   <Input aria-label={t.firstName as string} placeholder={t.firstName as string} value={firstName} onChange={(e) => { setFirstName(e.target.value); setNameDocConfirmed(false); }} className="h-14 text-xl rounded-[10px] border-2 border-slate-600 bg-slate-900 text-white focus:border-blue-400 font-bold" />
                   <Input aria-label={t.lastName as string} placeholder={t.lastName as string} value={lastName} onChange={(e) => { setLastName(e.target.value); setNameDocConfirmed(false); }} className="h-14 text-xl rounded-[10px] border-2 border-slate-600 bg-slate-900 text-white focus:border-blue-400 font-bold" />
                 </div>
               )}
               {detailStep === 1 && (
                 <div className="flex gap-4">
                   <Input aria-label={t.day as string} placeholder={t.day as string} inputMode="numeric" value={dobDay} onChange={(e) => setDobDay(e.target.value.replace(/\D/g, "").slice(0, 2))} className="h-16 text-xl text-center rounded-2xl border-2 border-slate-600 bg-slate-900 text-white w-1/4 font-bold" />
                   <Input aria-label={t.month as string} placeholder={t.month as string} inputMode="numeric" value={dobMonth} onChange={(e) => setDobMonth(e.target.value.replace(/\D/g, "").slice(0, 2))} className="h-16 text-xl text-center rounded-2xl border-2 border-slate-600 bg-slate-900 text-white w-1/4 font-bold" />
                   <Input aria-label={t.year as string} placeholder={t.year as string} inputMode="numeric" value={dobYear} onChange={(e) => setDobYear(e.target.value.replace(/\D/g, "").slice(0, 4))} className="h-16 text-xl text-center rounded-2xl border-2 border-slate-600 bg-slate-900 text-white flex-1 font-bold" />
                 </div>
               )}
               {detailStep === 2 && (
                 <div className="space-y-2">
                   <p className="text-slate-300 font-bold ml-1">{t.phoneHint as string}</p>
                   <Input aria-label={t.enterPhone as string} placeholder={t.phonePlaceholder as string} inputMode="tel" autoComplete="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} className="h-14 text-xl rounded-[10px] border-2 border-slate-600 bg-slate-900 text-white focus:border-blue-400 font-bold" />
                 </div>
               )}
               {detailStep === 3 && (
                 <Input aria-label={t.contactEmail as string} type="email" inputMode="email" autoComplete="email" placeholder="passenger@email.com" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="h-14 text-xl rounded-[10px] border-2 border-slate-600 bg-slate-900 text-white focus:border-blue-400 font-bold" />
               )}
               {detailStep === 4 && (
                 <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                   <button type="button" onClick={() => setGender("m")} aria-pressed={gender === "m"} className={`min-h-14 rounded-[10px] border-2 px-4 text-xl font-bold ${gender === "m" ? "border-emerald-500 bg-emerald-600 text-white" : "border-slate-600 bg-slate-900 text-white"}`}>{t.male as string}</button>
                   <button type="button" onClick={() => setGender("f")} aria-pressed={gender === "f"} className={`min-h-14 rounded-[10px] border-2 px-4 text-xl font-bold ${gender === "f" ? "border-emerald-500 bg-emerald-600 text-white" : "border-slate-600 bg-slate-900 text-white"}`}>{t.female as string}</button>
                 </div>
               )}
               {detailStep === 5 && (
                 <div className="rounded-[10px] border border-blue-500/40 bg-slate-900/80 p-4" aria-label={lang === "pt" ? "Confira seu nome letra por letra" : lang === "es" ? "Verifique su nombre letra por letra" : "Check your name letter by letter"}>
                   <p className="text-lg font-bold text-white">
                     {lang === "pt" ? "Confira seu nome, letra por letra, igual ao documento:" : lang === "es" ? "Verifique su nombre, letra por letra, igual al documento:" : "Check your name, letter by letter, exactly as on your document:"}
                   </p>
                   <p className="mt-2 break-words text-xl font-black tracking-wide text-white">{`${firstName} ${lastName}`.trim().toUpperCase()}</p>
                   <p className="mt-1 text-base leading-relaxed text-blue-200">{spellName(`${firstName} ${lastName}`.trim(), lang)}</p>
                   {nameHasAccent(`${firstName} ${lastName}`) && (
                     <p className="mt-2 text-base font-semibold text-amber-200">{accentWarning(lang)}</p>
                   )}
                   <p className="mt-2 text-base text-slate-300">
                     {lang === "pt" ? "Viagem internacional: passaporte. Dentro dos EUA: documento oficial com foto. Dentro do Brasil: RG/CIN ou CPF aceito pela companhia." : lang === "es" ? "Viaje internacional: pasaporte. Dentro de EE. UU.: documento oficial con foto. Dentro de Brasil: RG/CIN o CPF aceptado por la aerolínea." : "International trip: passport. Within the US: official photo ID. Within Brazil: RG/CIN or CPF as accepted by the airline."}
                   </p>
                   <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                     <Button onClick={() => { if (!voiceOn) setVoiceOn(true); speak(spellName(`${firstName} ${lastName}`.trim(), lang)); }} className="min-h-14 rounded-[5px] border border-slate-600 bg-slate-800 px-4 text-lg font-bold text-white hover:bg-slate-700">
                       <Volume2 className="mr-2 h-6 w-6" aria-hidden /> {lang === "pt" ? "Ouvir a soletração" : lang === "es" ? "Escuchar el deletreo" : "Hear the spelling"}
                     </Button>
                     <button onClick={() => setNameDocConfirmed((v) => !v)} aria-pressed={nameDocConfirmed}
                       className={`flex min-h-14 items-center justify-center gap-2 rounded-[5px] border px-4 text-lg font-bold ${nameDocConfirmed ? "border-emerald-500 bg-emerald-600 text-white" : "border-slate-600 bg-slate-800 text-white hover:bg-slate-700"}`}>
                       {nameDocConfirmed ? "✓ " : ""}{lang === "pt" ? "Confere com meu documento" : lang === "es" ? "Coincide con mi documento" : "It matches my document"}
                     </button>
                   </div>
                 </div>
               )}
               <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                 <Button
                   onClick={() => { if (detailStep > 0) { const n = detailStep - 1; setDetailStep(n); speak(detailTitles[n]); } }}
                   disabled={detailStep === 0}
                   className="min-h-14 text-lg font-bold bg-slate-700 hover:bg-slate-600 text-white rounded-2xl disabled:opacity-40"
                 >
                   ← {t.back as string}
                 </Button>
                 {detailStep < lastDetail ? (
                   <Button onClick={nextDetail} disabled={!detailValid[detailStep]} className="min-h-14 text-lg font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-2xl disabled:opacity-40">
                     {t.continue as string} <ArrowRight className="ml-2 h-6 w-6 inline" />
                   </Button>
                 ) : (
                   <Button onClick={() => createBooking(selectedFlight)} disabled={!detailValid.every(Boolean)} className="min-h-14 text-lg font-bold bg-emerald-500 hover:bg-emerald-400 text-white rounded-2xl shadow-lg shadow-emerald-500/20 disabled:opacity-40">
                     {t.continue as string} <ArrowRight className="ml-2 h-6 w-6 inline" />
                   </Button>
                 )}
               </div>
             </div>
           </div>
           );
         })()}

         {step === "checkout" && bookingData && (
           <div className="w-full max-w-3xl text-center space-y-4 mt-senior-step">
             <h2 className="text-[clamp(1.35rem,2.4vw,1.8rem)] leading-tight font-bold text-white mb-3">{t.cardData as string}</h2>
             <div className="bg-white rounded-[16px] p-5 border-2 border-emerald-500 text-left shadow-2xl">
               <PaymentForm 
                 clientSecret={bookingData.clientSecret} bookingId={bookingData.bookingId} referenceCode={bookingData.referenceCode} amount={bookingData.amount} currency={bookingData.currency}
                 onSuccess={() => {
                   speak(t.v_success as string);
                   toast({ title: t.toastSuccessTitle as string, description: t.toastSuccessDesc as string });
                   setTimeout(() => setLocation("/checkout/success?bookingId=" + bookingData.bookingId), 3000);
                 }}
                 onError={(msg) => {
                   toast({ title: t.toastCardTitle as string, description: msg, variant: "destructive" });
                   speak(t.v_cardError as string);
                 }}
               />
             </div>
           </div>
         )}
          </div>
        </main>

        {/* Right panel: voice + human help (collapsible) */}
        {showRightPanel && (
          <aside className="shrink-0 space-y-3 border-t border-slate-800 bg-slate-950/60 p-3 lg:w-[215px] lg:overflow-y-auto lg:border-l lg:border-t-0 xl:w-[270px]" aria-label="Voz e ajuda">
            <section>
              <h2 className="text-sm font-black uppercase tracking-widest text-slate-300">{lang === "pt" ? "Voz" : lang === "es" ? "Voz" : "Voice"}</h2>
              <div className="mt-2 grid gap-2">
                <button
                  onClick={() => { if (voiceOn) { stopNaturalSpeech(); setVoiceOn(false); } else { setVoiceOn(true); } }}
                  aria-pressed={voiceOn}
                  className={`flex min-h-12 items-center gap-2 rounded-[5px] border px-3 text-base font-bold ${voiceOn ? "border-blue-500 bg-blue-600 text-white" : "border-slate-700 bg-slate-800 text-slate-200"}`}>
                  {voiceOn ? <Volume2 className="h-5 w-5" aria-hidden /> : <VolumeX className="h-5 w-5" aria-hidden />}
                  {voiceOn ? (t.voiceOn as string) : (t.voiceOff as string)}
                </button>
                <button onClick={() => setVoiceSlow((v) => !v)} disabled={!voiceOn} aria-pressed={voiceSlow}
                  className={`flex min-h-12 items-center gap-2 rounded-[5px] border px-3 text-base font-bold disabled:opacity-40 ${voiceSlow ? "border-emerald-500 bg-emerald-600 text-white" : "border-slate-700 bg-slate-800 text-slate-200"}`}>
                  {voiceSlow ? (t.voiceSlow as string) : (t.voiceNormal as string)}
                </button>
                <button
                  onClick={() => { if (!voiceOn) setVoiceOn(true); speak(stepPromptText(step)); }}
                  disabled={voiceStatus !== null && !voiceStatus.supported}
                  className="flex min-h-12 items-center gap-2 rounded-[5px] border border-slate-700 bg-slate-800 px-3 text-base font-bold text-slate-100 hover:bg-slate-700 disabled:opacity-40">
                  <Volume2 className="h-5 w-5" aria-hidden /> {t.listenAgain as string}
                </button>
                {voiceStatus && voiceStatus.voiceNames.length > 0 && (
                  <label className="grid gap-1 text-base font-bold text-slate-200">
                    {lang === "pt" ? "Voz feminina" : lang === "es" ? "Voz femenina" : "Female voice"}
                    <select
                      value={voiceChoice}
                      onChange={(e) => {
                        const v = e.target.value;
                        setVoiceChoice(v);
                        try {
                          if (v) localStorage.setItem(`senior_voice_${lang}`, v);
                          else localStorage.removeItem(`senior_voice_${lang}`);
                        } catch { /* aparelho sem storage: vale só nesta visita */ }
                      }}
                      className="min-h-12 w-full rounded-[5px] border border-slate-700 bg-slate-800 px-3 text-base font-semibold text-white"
                      aria-label={lang === "pt" ? "Escolher a voz" : lang === "es" ? "Elegir la voz" : "Choose the voice"}
                    >
                      <option value="">
                        {lang === "pt" ? "Automática — melhor voz feminina" : lang === "es" ? "Automática — mejor voz femenina" : "Automatic — best female voice"}
                        {voiceStatus.bestVoiceName ? ` (${voiceStatus.bestVoiceName})` : ""}
                      </option>
                      {voiceStatus.voiceNames.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                )}
                {voiceStatus && voiceStatus.supported && voiceStatus.langVoices > 0 && !voiceStatus.naturalFemale && !voiceChoice && (
                  <p className="text-base font-semibold text-amber-300">
                    {lang === "pt"
                      ? "Neste aparelho não há voz feminina natural instalada para este idioma — usando a melhor voz disponível, que pode soar robótica. No Chrome ou Edge atualizado a voz fica bem mais humana."
                      : lang === "es"
                        ? "En este dispositivo no hay una voz femenina natural instalada para este idioma; se usa la mejor voz disponible, que puede sonar robótica. En Chrome o Edge actualizado suena mucho más humana."
                        : "This device has no natural female voice installed for this language — using the best available voice, which may sound robotic. In an up-to-date Chrome or Edge it sounds much more human."}
                  </p>
                )}
                <Button onClick={startVoiceRecognition}
                  className={`min-h-14 rounded-[5px] border text-lg font-bold shadow-lg ${isListening ? "border-blue-400 bg-blue-600 text-white animate-pulse" : "border-white bg-white text-slate-900 hover:bg-slate-100"}`}>
                  <Mic className={`mr-2 h-6 w-6 ${isListening ? "text-white" : "text-blue-700"}`} aria-hidden />
                  {t.speakLabel as string} {t.speakAgent as string}
                </Button>
                {voiceStatus && (!voiceStatus.supported || voiceStatus.langVoices === 0) && (
                  <p className="text-base font-semibold text-amber-300">
                    {!voiceStatus.supported ? (t.voiceUnavailable as string) : (t.voiceNoLang as string)}{" "}
                    <span className="text-amber-100">{t.voiceFallbackHelp as string}</span>
                  </p>
                )}
              </div>
            </section>
            {/* Assistência: toque grande, registro honesto */}
            <section aria-label={lang === "pt" ? "Assistência" : lang === "es" ? "Asistencia" : "Assistance"}>
              <h2 className="text-sm font-black uppercase tracking-widest text-slate-300">
                {lang === "pt" ? "Assistência — toque no que precisa" : lang === "es" ? "Asistencia — toque lo que necesita" : "Assistance — tap what you need"}
              </h2>
              <div className="mt-2 grid gap-2">
                {assistToggles.map(({ kind, label }) => {
                  const on = confirmedNeeds.some((n) => n.kind === kind);
                  return (
                    <button key={kind} onClick={() => toggleAssistNeed(kind, label)} aria-pressed={on}
                      className={`flex min-h-12 items-center gap-2 rounded-[5px] border px-3 text-left text-base font-bold ${on ? "border-emerald-500 bg-emerald-600 text-white" : "border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700"}`}>
                      <span aria-hidden>{on ? "✓" : "+"}</span> {label}
                    </button>
                  );
                })}
              </div>
              {confirmedNeeds.length > 0 && (
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{assistanceHonestNote(lang)}</p>
              )}
            </section>
            <section>
              <h2 className="text-sm font-black uppercase tracking-widest text-slate-300">{lang === "pt" ? "Ajuda de uma pessoa" : lang === "es" ? "Ayuda de una persona" : "Help from a person"}</h2>
              <a href={whatsappHref} target="_blank" rel="noreferrer"
                className="mt-2 flex min-h-14 items-center justify-center gap-2 rounded-[5px] bg-emerald-600 px-3 text-lg font-bold text-white hover:bg-emerald-500">
                <MessageCircle className="h-6 w-6" aria-hidden /> {t.talkHuman as string}
              </a>
              <p className="mt-2 text-base text-slate-300">
                {t.footerContact as string}{" "}
                <a href={whatsappHref} target="_blank" rel="noreferrer" className="font-bold text-emerald-300 underline">{AGENCY_WHATSAPP_DISPLAY}</a>
              </p>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {lang === "pt"
                  ? "Um passo de cada vez, sem pressa. Nada é reservado ou cobrado aqui sem a sua confirmação — quem fecha é o Michel."
                  : "One step at a time. Nothing is booked or charged without your confirmation."}
              </p>
            </section>
          </aside>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-400 sm:px-4">
        <p><span className="font-bold text-white">Michels Travel</span> · © 2026</p>
        <nav className="flex gap-4 font-bold uppercase tracking-wider">
          <Link href="/help"><span className="cursor-pointer hover:text-white">{t.support as string}</span></Link>
          <Link href="/privacy"><span className="cursor-pointer hover:text-white">{t.privacy as string}</span></Link>
          <Link href="/terms"><span className="cursor-pointer hover:text-white">{t.terms as string}</span></Link>
        </nav>
      </footer>

      {/* Rodada 9 — Fase A item 4: confirmação falada antes de avançar.
          A voz do Terminal lê a pergunta em voz alta (useEffect em
          confirmKind) e o idoso toca Sim p/ continuar ou Não p/ corrigir. */}
      {confirmKind && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-xl rounded-2xl border-2 border-blue-500 bg-slate-900 p-5 text-center shadow-2xl">
            <p className="text-lg font-bold uppercase tracking-wider text-blue-400">{t.confirmCheck as string}</p>
            <h2 className="mt-4 text-[clamp(1.3rem,2.2vw,1.65rem)] leading-tight font-bold text-white leading-tight">{confirmText(confirmKind)}</h2>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button onClick={confirmYes} className="min-h-14 text-xl font-extrabold bg-emerald-500 hover:bg-emerald-400 text-white rounded-2xl shadow-xl">
                {t.confirmYes as string}
              </Button>
              <Button onClick={confirmNo} className="min-h-14 text-xl font-extrabold bg-slate-700 hover:bg-slate-600 text-white rounded-2xl border border-slate-600 shadow-xl">
                {t.confirmNo as string}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

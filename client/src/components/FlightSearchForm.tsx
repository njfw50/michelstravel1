/* FlightSearchForm — Phase 1 terminal restyle (2026-12-09, preview):
   5px radius, compact trip-type control, aria labels, visible focus.
   Search logic / validation / URL params unchanged. */
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { format } from "date-fns";
import { 
  Calendar as CalendarIcon, 
  Users, 
  Search, 
  ArrowRightLeft, 
  Plus, 
  Minus, 
  ChevronDown, 
  Trash2,
  MapPin,
  Plane,
  Sparkles,
  ArrowRight
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { LocationSearch } from "./LocationSearch";
import { resolveSearchAirportCode } from "@/lib/airports";

interface FlightSearchFormProps {
  className?: string;
  isCompact?: boolean;
  defaultValues?: {
    origin: string;
    destination: string;
    date: Date | undefined;
    returnDate?: Date | undefined;
    passengers: string;
    adults?: string;
    children?: string;
    infants?: string;
    childAges?: string;
    infantAges?: string;
    cabinClass?: string;
    tripType?: string;
    legs?: MultiCityLeg[];
  };
  extraSearchParams?: Record<string, string | undefined>;
}

interface MultiCityLeg {
  origin: string;
  destination: string;
  date: Date | undefined;
}

export function FlightSearchForm({ className, isCompact = false, defaultValues, extraSearchParams }: FlightSearchFormProps) {
  const [_, setLocation] = useLocation();
  const { toast } = useToast();
  const { t, language } = useI18n();
  const [tripType, setTripType] = useState(
    defaultValues
      ? defaultValues.tripType || (defaultValues.returnDate ? "round-trip" : "one-way")
      : "round-trip",
  );
  
  const [origin, setOrigin] = useState(defaultValues?.origin || "");
  const [destination, setDestination] = useState(defaultValues?.destination || "");
  const [date, setDate] = useState<Date | undefined>(defaultValues?.date);
  const [returnDate, setReturnDate] = useState<Date | undefined>(defaultValues?.returnDate);

  const [multiCityLegs, setMultiCityLegs] = useState<MultiCityLeg[]>(
    defaultValues?.legs || [
      { origin: "", destination: "", date: undefined },
      { origin: "", destination: "", date: undefined },
    ]
  );

  const [adults, setAdults] = useState(Number(defaultValues?.adults || "1"));
  const [children, setChildrenRaw] = useState(Number(defaultValues?.children || "0"));
  const [infants, setInfantsRaw] = useState(Number(defaultValues?.infants || "0"));
  // Idade de cada criança (2–11) e bebê (0–1) na data da viagem:
  // servidor recusa contagem sem idade (fail-closed, Léo 30/dez).
  // Aceita "5,7" ou "[5,7]"; posição vazia/fora da faixa (criança
  // 2–11, bebê 0–1) cai no padrão visível do select — nunca idade
  // inválida (ex.: "".split(",") daria [0]) a caminho do servidor.
  const parseAges = (v: string | undefined, n: number, fallback: number, min: number, max: number) => {
    const parts = (v || "").replace(/[\[\]]/g, "").split(",");
    return Array.from({ length: n }, (_, i) => {
      const raw = parts[i]?.trim();
      const age = raw ? Number(raw) : NaN;
      return Number.isInteger(age) && age >= min && age <= max ? age : fallback;
    });
  };
  const [childAges, setChildAges] = useState<number[]>(() => parseAges(defaultValues?.childAges, Number(defaultValues?.children || "0"), 5, 2, 11));
  const [infantAges, setInfantAges] = useState<number[]>(() => parseAges(defaultValues?.infantAges, Number(defaultValues?.infants || "0"), 1, 0, 1));
  const resizeAges = (set: (a: number[]) => void, ages: number[], n: number, fallback: number) =>
    set(Array.from({ length: n }, (_, i) => ages[i] ?? fallback));
  const setChildren = (n: number) => { setChildrenRaw(n); resizeAges(setChildAges, childAges, n, 5); };
  const setInfants = (n: number) => { setInfantsRaw(n); resizeAges(setInfantAges, infantAges, n, 1); };
  const [cabinClass, setCabinClass] = useState(defaultValues?.cabinClass || "economy");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [departureOpen, setDepartureOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);

  const totalPassengers = adults + children + infants;

  useEffect(() => {
    if (!defaultValues) return;
    setTripType(defaultValues.tripType || (defaultValues.returnDate ? "round-trip" : "one-way"));
    setOrigin(defaultValues.origin || "");
    setDestination(defaultValues.destination || "");
    setDate(defaultValues.date);
    setReturnDate(defaultValues.returnDate);
    setAdults(Number(defaultValues.adults || "1"));
    setChildren(Number(defaultValues.children || "0"));
    setInfants(Number(defaultValues.infants || "0"));
    setChildAges(parseAges(defaultValues.childAges, Number(defaultValues.children || "0"), 5, 2, 11));
    setInfantAges(parseAges(defaultValues.infantAges, Number(defaultValues.infants || "0"), 1, 0, 1));
    setCabinClass(defaultValues.cabinClass || "economy");
    if (defaultValues.legs) {
       setMultiCityLegs(defaultValues.legs);
    }
  }, [defaultValues]);

  /* Calendário (Parte 3-A): a volta nunca pode ser anterior à ida.
     Quando a ida muda para depois da volta já escolhida, a volta é
     limpa — nunca segue um intervalo inválido para a busca. */
  const handleDepartureSelect = (next: Date | undefined) => {
    setDate(next);
    setDepartureOpen(false);
    if (next && returnDate && returnDate < next) setReturnDate(undefined);
  };
  const handleReturnSelect = (next: Date | undefined) => {
    if (next && date && next < date) {
      toast({ title: t("search.validation_error"), description: t("search.return_before_departure"), variant: "destructive" });
      return;
    }
    setReturnDate(next);
    setReturnOpen(false);
  };

  const classLabel = (id: string) => t(`class.${id}`);
  const appendExtraSearchParams = (params: URLSearchParams) => {
    if (!extraSearchParams) return;
    for (const [key, value] of Object.entries(extraSearchParams)) {
      if (value) params.set(key, value);
    }
  };

  const updateLeg = (index: number, field: keyof MultiCityLeg, value: any) => {
    const updated = [...multiCityLegs];
    updated[index] = { ...updated[index], [field]: value };
    setMultiCityLegs(updated);
  };

  const addLeg = () => {
    if (multiCityLegs.length >= 5) return;
    const lastLeg = multiCityLegs[multiCityLegs.length - 1];
    setMultiCityLegs([...multiCityLegs, { origin: lastLeg.destination, destination: "", date: undefined }]);
  };

  const removeLeg = (index: number) => {
    if (multiCityLegs.length <= 2) return;
    setMultiCityLegs(multiCityLegs.filter((_, i) => i !== index));
  };

  const handleSearch = async (e: React.FormEvent | React.MouseEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (tripType === "multi-city") {
      for (let i = 0; i < multiCityLegs.length; i++) {
        const leg = multiCityLegs[i];
        const legOrigin = resolveSearchAirportCode(leg.origin);
        const legDestination = resolveSearchAirportCode(leg.destination);
        if (!legOrigin || !legDestination || !leg.date) {
          toast({ title: t("search.validation_error"), description: `${t("search.fill_all_fields")} (Leg ${i+1})`, variant: "destructive" });
          return;
        }
      }
      const params = new URLSearchParams();
      params.set("tripType", "multi-city");
      params.set("legs", JSON.stringify(multiCityLegs.map(l => ({
        origin: resolveSearchAirportCode(l.origin) || l.origin,
        destination: resolveSearchAirportCode(l.destination) || l.destination,
        date: l.date ? format(l.date, "yyyy-MM-dd") : "",
      }))));
      params.set("adults", adults.toString());
      params.set("children", children.toString());
      params.set("infants", infants.toString());
      if (children > 0) params.set("childAges", childAges.slice(0, children).join(","));
      if (infants > 0) params.set("infantAges", infantAges.slice(0, infants).join(","));
      params.set("cabinClass", cabinClass);
      appendExtraSearchParams(params);
      setLocation(`/search?${params.toString()}`);
      return;
    }

    /* P0-2 (bug "preencha todos os campos" com os campos preenchidos):
       `origin`/`destination` só eram preenchidos ao CLICAR numa sugestão
       — como a lista nunca carregava, o estado ficava vazio e a
       validação falhava. Agora o IATA digitado ("EWR", "Newark (EWR)",
       cidade sem ambiguidade) também resolve; texto que não resolve
       nem é IATA pede a escolha na lista, em vez do erro genérico. */
    const originCode = resolveSearchAirportCode(origin);
    const destinationCode = resolveSearchAirportCode(destination);

    if ((!originCode && origin?.trim()) || (!destinationCode && destination?.trim())) {
      const pickFromList =
        language === "en"
          ? "Pick the airport from the suggestion list (or type its IATA code, e.g. EWR)."
          : language === "es"
            ? "Elige el aeropuerto de la lista de sugerencias (o escribe su código IATA, ej. EWR)."
            : "Escolha o aeroporto na lista de sugestões (ou digite o código IATA, ex. EWR).";
      toast({ title: t("search.validation_error"), description: pickFromList, variant: "destructive" });
      return;
    }

    if (!originCode || !destinationCode || !date) {
        toast({ title: t("search.validation_error"), description: t("search.fill_all_fields"), variant: "destructive" });
        return;
    }

    const params = new URLSearchParams();
    params.set("origin", originCode.toUpperCase());
    params.set("destination", destinationCode.toUpperCase());
    params.set("date", format(date, "yyyy-MM-dd"));
    params.set("tripType", tripType);
    if (tripType === "round-trip" && returnDate) {
        params.set("returnDate", format(returnDate, "yyyy-MM-dd"));
    }
    params.set("adults", adults.toString());
    params.set("children", children.toString());
    params.set("infants", infants.toString());
    if (children > 0) params.set("childAges", childAges.slice(0, children).join(","));
    if (infants > 0) params.set("infantAges", infantAges.slice(0, infants).join(","));
    params.set("cabinClass", cabinClass);
    appendExtraSearchParams(params);

    setLocation(`/search?${params.toString()}`);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: isCompact ? -20 : 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={cn(
        "relative z-10 mx-auto w-full min-w-0 text-left transition-all duration-300",
        isCompact 
          ? "rounded-[5px] rounded-[5px] border border-white/10 bg-slate-900/40 backdrop-blur-3xl shadow-xl"
          : "max-w-6xl rounded-[5px] rounded-[5px] border border-white/10 bg-slate-900/60 backdrop-blur-3xl shadow-xl",
        className
      )}
      id="flight-search-form"
    >
      {/* Glossy Overlay */}
      <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent pointer-events-none rounded-[inherit]" />

      <div className={cn(isCompact ? "p-2.5 sm:p-3" : "p-2.5 sm:p-3 md:p-6")}>
        {!isCompact && (
          <div className="mb-2 md:mb-8 flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-6">
            <Tabs value={tripType} onValueChange={setTripType} className="w-full md:w-auto">
              <TabsList className="flex h-10 md:h-14 w-full md:w-auto justify-between md:justify-start gap-1 overflow-x-auto items-center rounded-[5px] md:rounded-[5px] bg-white/5 p-1 border border-white/5 scrollbar-hide">
                {["round-trip", "one-way", "multi-city"].map((type) => (
                  <TabsTrigger
                    key={type}
                    value={type}
                    className="min-w-0 flex-1 md:flex-none whitespace-nowrap text-nowrap rounded-[5px] md:rounded-[5px] px-1 sm:px-3 md:px-5 py-1.5 md:py-2 text-[9px] sm:text-[11px] md:text-[12px] font-black uppercase tracking-normal md:tracking-[0.1em] text-slate-300 transition-all data-[state=active]:bg-blue-600 data-[state=active]:text-white data-[state=active]:shadow-xl"
                  >
                    {t(`search.${type.replace("-", "_")}`)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            <div className="flex items-center gap-4">
               <div className="flex items-center gap-2 px-4 py-2 rounded-[5px] bg-white/5 border border-white/5">
                  <Sparkles className="h-4 w-4 text-coral-500" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">{t("search.midnight_search")}</span>
               </div>
            </div>
          </div>
        )}

        {isCompact && (
          <div className="mb-2 flex flex-nowrap items-center gap-1" role="group" aria-label={t("search.pax_class")}>
            {["round-trip", "one-way", "multi-city"].map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={tripType === type}
                onClick={() => setTripType(type)}
                className={cn(
                  "min-h-9 min-w-0 flex-1 whitespace-nowrap rounded-[5px] border px-1 text-[9px] font-black uppercase tracking-normal transition-colors focus-visible:ring-2 focus-visible:ring-white/70 sm:flex-none sm:px-3 sm:text-[10px] sm:tracking-widest",
                  tripType === type
                    ? "border-transparent bg-blue-700 text-white"
                    : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white",
                )}
                style={tripType === type ? { boxShadow: "inset 0 -2px 0 #FA5F52" } : undefined}
              >
                {t(`search.${type.replace("-", "_")}`)}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSearch} className={cn(isCompact ? "space-y-2.5" : "space-y-2.5 md:space-y-8")}>
          {tripType !== "multi-city" ? (
             <div className={cn(
              "grid w-full min-w-0 gap-2.5 md:gap-3.5 items-end",
              isCompact ? "grid-cols-1 md:grid-cols-12" : "grid-cols-1 md:grid-cols-11"
            )}>
              {/* Origin & Destination Group */}
              <div className={cn("relative flex w-full min-w-0 flex-col md:grid md:items-end gap-2 md:gap-4", "md:col-span-7 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]")}>
                {/* Departure Location */}
                <div className="relative w-full">
                    <LocationSearch
                      label={t("search.from")}
                      value={origin}
                      onChange={setOrigin}
                      placeholder={t("search.from")}
                      isLarge={!isCompact}
                      className="w-full"
                      dark={true}
                    />
                </div>

                {/* Swap Button — no celular fica à DIREITA do vão entre os
                    campos (antes, centrado, cobria o rótulo "DESTINO" /
                    "TO" do campo de baixo: o rótulo é curto e alinhado à
                    esquerda, a direita do vão é espaço vazio). No desktop
                    continua centrado entre as duas colunas. */}
		                <div className="flex items-center justify-end md:justify-center z-20 -my-3 md:my-0 md:relative">
		                  <button
		                    type="button"
		                    onClick={() => { const tmp = origin; setOrigin(destination); setDestination(tmp); }}
		                    className={cn(
		                      "rounded-[5px] border border-white/10 bg-slate-800 shadow-[0_0_20px_rgba(0,0,0,0.5)] text-blue-400 hover:text-white hover:border-blue-500 hover:bg-blue-600 transition-all active:scale-90",
		                      isCompact ? "h-10 w-10 md:h-11 md:w-11" : "h-10 w-10 md:h-16 md:w-16"
		                    )}
		                  >
		                    <ArrowRightLeft className="h-4 w-4 md:h-5 md:w-5 mx-auto rotate-90 md:rotate-0" />
		                  </button>
		                </div>

                {/* Arrival Location */}
                <div className="relative w-full">
                    <LocationSearch
                      label={t("search.to")}
                      value={destination}
                      onChange={setDestination}
                      placeholder={t("search.to")}
                      isLarge={!isCompact}
                      className="w-full"
                      dark={true}
                    />
                </div>
              </div>

              {/* Dates */}
              <div className={cn(
                "grid gap-4",
                isCompact ? "md:col-span-5 grid-cols-2" : "md:col-span-4 grid-cols-2"
              )}>
                  <div className="relative">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-300 block pl-1 mb-2">{t("search.departure")}</label>
                    <Popover open={departureOpen} onOpenChange={setDepartureOpen}>
                      <PopoverTrigger asChild>
                        <button type="button" className={cn(
                          "w-full bg-slate-950/40 border border-white/10 rounded-[5px] px-3 flex items-center justify-between text-left hover:bg-white/5 hover:border-blue-500/50 transition-all group",
                          isCompact ? "h-11 md:h-14" : "h-14 md:h-20"
                        )}>
                          <div className="flex min-w-0 items-center gap-1.5 truncate">
                            <CalendarIcon className={cn("shrink-0 text-blue-400", "h-4 w-4")} />
                            <span className={cn("font-black truncate uppercase tracking-wide min-w-0", !date ? "text-slate-400" : "text-white", "text-[10px] md:text-[11px]")}>
                              {/* Rodada 3: no botão cabe só o rótulo curto — "FECHA DE
                                  VUELTA" (117px) não cabia nos ~94px úteis do botão
                                  (medido no código: célula 150px − padding − ícone).
                                  O rótulo completo continua acima do botão. */}
                              {date ? format(date, language === "en" ? "MM/dd/yyyy" : "dd/MM/yyyy") : t("search.departure_short")}
                            </span>
                          </div>
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="p-0 border border-white/10 bg-slate-950 shadow-2xl rounded-[5px] overflow-hidden" align="start">
                        <Calendar mode="single" selected={date} defaultMonth={date} onSelect={handleDepartureSelect} disabled={(d) => d < new Date()} className="bg-slate-950 text-white" />
                      </PopoverContent>
                    </Popover>
                  </div>

                  <div className="relative">
                    <label className={cn("text-[10px] font-black uppercase tracking-widest text-slate-300 block pl-1 mb-2", tripType === "one-way" && "opacity-40")}>{t("search.return")}</label>
                    <Popover open={returnOpen} onOpenChange={setReturnOpen}>
                      <PopoverTrigger asChild disabled={tripType === "one-way"}>
                        <button type="button" className={cn(
                          "w-full bg-slate-950/40 border border-white/10 rounded-[5px] px-3 flex items-center justify-between text-left transition-all group",
                          isCompact ? "h-11 md:h-14" : "h-14 md:h-20",
                          tripType === "one-way" ? "opacity-20 cursor-not-allowed" : "hover:bg-white/5 hover:border-blue-500/50"
                        )}>
                          <div className="flex min-w-0 items-center gap-1.5 truncate">
                            <CalendarIcon className={cn(tripType === "one-way" ? "text-slate-700" : "text-blue-400", "h-4 w-4 shrink-0")} />
                            <span className={cn("font-black truncate uppercase tracking-wide min-w-0", !returnDate ? "text-slate-400" : "text-white", "text-[10px] md:text-[11px]")}>
                              {tripType === "one-way" ? "—" : returnDate ? format(returnDate, language === "en" ? "MM/dd/yyyy" : "dd/MM/yyyy") : t("search.return_short")}
                            </span>
                          </div>
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="p-0 border border-white/10 bg-slate-950 shadow-2xl rounded-[5px] overflow-hidden" align="start">
                        <Calendar mode="single" selected={returnDate} defaultMonth={returnDate || date} onSelect={handleReturnSelect} disabled={(d) => (date ? d < date : d < new Date())} className="bg-slate-950 text-white" />
                      </PopoverContent>
                    </Popover>
                  </div>
              </div>
            </div>
          ) : (
            /* Multi-City Legs */
            <div className="space-y-6">
              <AnimatePresence initial={false}>
                {multiCityLegs.map((leg, index) => (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="grid grid-cols-1 md:grid-cols-11 gap-4 items-end bg-white/5 p-6 rounded-[5px] border border-white/5 relative group"
                  >
                    <div className="md:col-span-3">
                      <LocationSearch
                        label={t("search.from")}
                        value={leg.origin}
                        onChange={(val) => updateLeg(index, "origin", val)}
                        placeholder={t("search.from")}
                        isLarge={true}
                        dark={true}
                      />
                    </div>
                    <div className="md:col-span-1 flex items-center justify-center pb-2">
                       <div className="h-10 w-10 rounded-[5px] bg-blue-600/10 border border-blue-500/20 flex items-center justify-center">
                          <Plane className="h-4 w-4 text-blue-400 md:rotate-0 rotate-90" />
                       </div>
                    </div>
                    <div className="md:col-span-3">
                      <LocationSearch
                        label={t("search.to")}
                        value={leg.destination}
                        onChange={(val) => updateLeg(index, "destination", val)}
                        placeholder={t("search.to")}
                        isLarge={true}
                        dark={true}
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block pl-1 mb-2">{t("search.date")}</label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <button type="button" className="h-14 md:h-20 w-full bg-slate-950/40 border border-white/10 rounded-[5px] px-3 flex items-center justify-between text-left hover:bg-white/5 hover:border-blue-500/50 transition-all">
                            <div className="flex min-w-0 items-center gap-1.5 truncate">
                              <CalendarIcon className="text-blue-400 h-4 w-4 shrink-0" />
                              <span className={cn("font-black truncate uppercase tracking-wide min-w-0 text-[10px] md:text-[11px]", !leg.date ? "text-slate-400" : "text-white")}>
                                {leg.date ? format(leg.date, language === "en" ? "MM/dd/yyyy" : "dd/MM/yyyy") : t("search.departure_date")}
                              </span>
                            </div>
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="p-0 border border-white/10 bg-slate-950 shadow-2xl rounded-[5px] overflow-hidden" align="start">
                          <Calendar 
                            mode="single" 
                            selected={leg.date} 
                            onSelect={(val) => updateLeg(index, "date", val)} 
                            disabled={(d) => {
                              if (index > 0 && multiCityLegs[index-1].date) {
                                return d < multiCityLegs[index-1].date!;
                              }
                              return d < new Date();
                            }}
                            className="bg-slate-950 text-white" 
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                    <div className="md:col-span-1 flex items-center justify-end pb-2">
                      {multiCityLegs.length > 2 && (
                        <Button 
                          type="button" 
                          variant="ghost" 
                          size="icon" 
                          className="h-10 w-10 md:h-12 md:w-12 rounded-[5px] text-slate-300 hover:text-red-400 hover:bg-red-500/10 transition-all"
                          onClick={() => removeLeg(index)}
                        >
                          <Trash2 className="h-5 w-5" />
                        </Button>
                      )}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              
              <div className="flex justify-start">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={addLeg}
                    disabled={multiCityLegs.length >= 5}
                    className="h-12 rounded-[5px] bg-white/5 border border-white/10 text-xs font-black uppercase tracking-widest text-blue-400 hover:bg-blue-600 hover:text-white transition-all px-8"
                  >
                    <Plus className="h-4 w-4 mr-3" />
                    {t("search.multi_city_add")}
                  </Button>
              </div>
            </div>
          )}

          {/* Passengers & Search Button Row */}
          <div className="grid grid-cols-1 md:grid-cols-11 gap-2.5 md:gap-6 items-end pt-3 md:pt-8 border-t border-white/5">
             {/* Passenger / Class Picker */}
             <div className="md:col-span-7">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block pl-1 mb-2">{t("search.pax_class")}</label>
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" className="min-h-12 md:min-h-16 h-auto py-2 w-full px-3.5 md:px-6 rounded-[5px] md:rounded-[5px] bg-slate-950/40 border border-white/10 text-white flex items-center gap-3 md:gap-4 hover:border-blue-500/50 hover:bg-white/5 transition-all shadow-xl group">
                      <div className="flex items-center gap-3 flex-wrap">
                         <Users className="h-5 w-5 text-blue-400" />
                         <span className="text-xs font-black uppercase tracking-widest">{totalPassengers} {t("search.pax")}</span>
                         {(children > 0 || infants > 0) && (
                           <span className="text-[10px] font-bold normal-case tracking-normal text-slate-300" data-testid="text-pax-ages">
                             {[
                               ...childAges.slice(0, children).map((age, i) => `${t("search.child_age")} ${i + 1}: ${age}`),
                               ...infantAges.slice(0, infants).map((age, i) => `${t("search.infant_age")} ${i + 1}: ${age}`),
                             ].join(" · ")}
                           </span>
                         )}
                      </div>
                      <div className="h-4 w-px bg-white/10" />
                      <div className="flex items-center gap-2">
                         <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-300 group-hover:text-blue-300 transition-colors uppercase">{classLabel(cabinClass)}</span>
                         <ChevronDown className="h-4 w-4 text-slate-400" />
                      </div>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 p-8 rounded-[5px] border border-white/10 bg-slate-950 shadow-2xl relative overflow-hidden" align="start">
                      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 via-coral-500 to-indigo-600" />
                      <div className="space-y-8 relative z-10">
                        <div className="space-y-4">
                          <p className="text-[10px] font-black uppercase tracking-widest text-slate-300">{t("search.travel_class")}</p>
                          <div className="grid grid-cols-2 gap-3">
                            {["economy", "business", "first"].map(cls => (
                              <button key={cls} type="button" onClick={() => setCabinClass(cls)} className={cn("py-3 px-2 rounded-[5px] text-[10px] font-black uppercase tracking-widest border transition-all", cabinClass === cls ? "bg-blue-600 border-blue-600 text-white shadow-xl shadow-blue-600/20" : "bg-white/5 border-white/5 text-slate-300 hover:border-blue-500/30")}>
                                {classLabel(cls)}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="space-y-6">
                          <p className="text-[10px] font-black uppercase tracking-widest text-slate-300">{t("search.select_travelers")}</p>
                          {[
                            { label: t("search.adults"), description: t("search.adults_desc"), val: adults, set: setAdults, min: 1 },
                            { label: t("search.children"), description: t("search.children_desc"), val: children, set: setChildren, min: 0 },
                            { label: t("search.infants"), description: t("search.infants_desc"), val: infants, set: setInfants, min: 0 }
                          ].map(p => (
                            <div key={p.label} className="flex justify-between items-center">
                              <div>
                                <p className="text-sm font-bold text-white">{p.label}</p>
                                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{p.description}</p>
                              </div>
                              <div className="flex items-center gap-5">
                                <button type="button" onClick={() => p.set(Math.max(p.min, p.val - 1))} className="h-10 w-10 rounded-[5px] border border-white/10 bg-white/5 flex items-center justify-center text-slate-400 hover:text-white hover:bg-blue-600 transition-all active:scale-90"><Minus className="h-4 w-4" /></button>
                                <span className="text-base font-black w-4 text-center text-white">{p.val}</span>
                                <button type="button" onClick={() => p.set(Math.min(9, p.val + 1))} className="h-10 w-10 rounded-[5px] border border-white/10 bg-white/5 flex items-center justify-center text-slate-400 hover:text-white hover:bg-blue-600 transition-all active:scale-90"><Plus className="h-4 w-4" /></button>
                              </div>
                            </div>
                          ))}
                          {(children > 0 || infants > 0) && (
                            <div className="space-y-3">
                              {childAges.slice(0, children).map((age, i) => (
                                <label key={`c${i}`} className="flex justify-between items-center text-sm font-bold text-white">
                                  {t("search.child_age")} {i + 1}
                                  <select aria-label={`${t("search.child_age")} ${i + 1}`} value={age} onChange={(e) => setChildAges(childAges.map((a, j) => j === i ? Number(e.target.value) : a))} className="h-10 rounded-[5px] border border-white/10 bg-slate-900 px-3 text-white">
                                    {[2,3,4,5,6,7,8,9,10,11].map((a) => <option key={a} value={a}>{a}</option>)}
                                  </select>
                                </label>
                              ))}
                              {infantAges.slice(0, infants).map((age, i) => (
                                <label key={`i${i}`} className="flex justify-between items-center text-sm font-bold text-white">
                                  {t("search.infant_age")} {i + 1}
                                  <select aria-label={`${t("search.infant_age")} ${i + 1}`} value={age} onChange={(e) => setInfantAges(infantAges.map((a, j) => j === i ? Number(e.target.value) : a))} className="h-10 rounded-[5px] border border-white/10 bg-slate-900 px-3 text-white">
                                    {[0,1].map((a) => <option key={a} value={a}>{a}</option>)}
                                  </select>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                  </PopoverContent>
                </Popover>
             </div>

	             <div className="md:col-span-4">
	                <Button 
	                  onClick={handleSearch}
	                  disabled={isSubmitting}
	                  className={cn(
	                    "w-full bg-blue-600 hover:bg-blue-500 text-white font-black uppercase tracking-[0.3em] shadow-2xl shadow-blue-600/20 transition-all hover:scale-[1.02] active:scale-95",
	                    isCompact ? "h-14 md:h-14 rounded-[5px] text-[10px]" : "h-12 md:h-20 rounded-[5px] rounded-[5px] text-xs"
	                  )}
	                >
	                  <Search className="h-5 w-5 mr-3" />
	                  {isSubmitting ? t("results.loading") : t("home.hero.cta")}
	                </Button>
	             </div>
          </div>
        </form>
      </div>
    </motion.div>
  );
}

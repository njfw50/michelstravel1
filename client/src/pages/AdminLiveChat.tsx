import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Send,
  ArrowLeft,
  MessageSquare,
  User,
  Bot,
  UserCheck,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Lock,
  Loader2,
  Headphones,
  Video,
  Plane,
  Eye,
  X,
  Calendar,
  MapPin,
  Pencil,
  StickyNote,
  Receipt,
  Share2,
  Search,
  Plus,
  Trash2,
  Users,
  Mic,
  PanelLeft,
  PanelLeftClose,
  ArrowRight,
  Square,
  Circle,
} from "lucide-react";
import { useLocation } from "wouter";
import { useDebounce } from "@/hooks/use-debounce";
import type { FlightOffer } from "@shared/schema";
import {
  buildSeniorRecommendations,
  type SeniorPreferences,
  type SeniorRecommendationKind,
} from "@/lib/senior-flight";
import {
  buildSeniorAgentTips,
  buildSeniorQuickReplies,
  buildSeniorSessionSummary,
  buildSharedFlightGuidance,
  formatLiveSessionEntryPoint,
  getLiveSessionTheme,
  getSeniorPreferencesFromContext,
  getSeniorRecommendationLabel,
  isSeniorServiceMode,
  type LiveSessionContextSnapshot,
} from "@/lib/live-session-context";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/lib/i18n";

interface PlaceResult {
  id: string;
  name: string;
  iataCode: string;
  cityName: string;
  countryName: string;
  type: string;
}

function AdminLocationInput({
  value,
  onChange,
  placeholder,
  testId,
  label,
}: {
  value: string;
  onChange: (iata: string) => void;
  placeholder: string;
  testId: string;
  label?: string;
}) {
  const [query, setQuery] = useState("");
  const [displayText, setDisplayText] = useState(value);
  const debouncedQuery = useDebounce(query, 400);
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const selectedRef = useRef(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (debouncedQuery && debouncedQuery.length >= 2 && !selectedRef.current) {
      setLoading(true);
      fetch(`/api/places/search?query=${encodeURIComponent(debouncedQuery)}`)
        .then((r) => r.json())
        .then((data) => {
          setResults(Array.isArray(data) ? data : data?.status === "ok" && Array.isArray(data.places) ? data.places : []);
          setOpen(true);
        })
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }
    selectedRef.current = false;
  }, [debouncedQuery]);

  useEffect(() => {
    if (value === "" && displayText !== "") {
      setDisplayText("");
      setQuery("");
    }
  }, [value]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const handleSelect = (place: PlaceResult) => {
    const text = `${place.cityName || place.name} (${place.iataCode})`;
    selectedRef.current = true;
    setQuery(text);
    setDisplayText(text);
    onChange(place.iataCode);
    setOpen(false);
  };

  return (
    <div className="relative space-y-1.5" ref={wrapperRef}>
      {label && <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">{label}</label>}
      <div className="relative">
        <MapPin className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          value={displayText || query}
          onChange={(e) => {
            setDisplayText("");
            setQuery(e.target.value);
            if (e.target.value === "") {
              onChange("");
              setOpen(false);
            }
          }}
          onFocus={() => { if (results.length > 0) setOpen(true); }}
          placeholder={placeholder}
          className="pl-7 text-sm h-9 glass bg-white/5 border-white/10 text-white focus:border-primary/50"
          autoComplete="off"
          autoCorrect="off"
          spellCheck="false"
          data-testid={testId}
        />
        {loading && <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-muted-foreground" />}
      </div>
      {open && results.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-slate-900/90 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl z-[999] max-h-64 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
          {results.map((place) => (
            <button
              type="button"
              key={place.id}
              onClick={() => handleSelect(place)}
              data-testid={`place-option-${place.iataCode}`}
              className="w-full text-left px-4 py-3 hover:bg-white/10 flex items-center gap-3 transition-colors border-b border-white/5 last:border-0"
            >
              <div className="h-8 w-8 rounded-lg bg-blue-500/20 flex items-center justify-center shrink-0 border border-blue-500/30">
                {place.type === "airport" ? (
                  <Plane className="h-4 w-4 text-blue-400" />
                ) : (
                  <MapPin className="h-4 w-4 text-blue-400" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white truncate">{place.cityName || place.name}</span>
                  <span className="text-blue-400 font-black text-xs">({place.iataCode})</span>
                </div>
                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5 truncate">
                  {place.name} • {place.countryName}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface Message {
  id: string;
  conversationId: string;
  role: string;
  content: string;
  createdAt: string;
}

interface Conversation {
  id: string;
  title: string;
  visitorId: string | null;
  language: string | null;
  escalated: boolean;
  escalatedAt: string | null;
  resolved: boolean;
  createdAt: string;
  messages: Message[];
}

interface LiveSessionRequest {
  id: string;
  conversationId: string | null;
  visitorId: string | null;
  language: string | null;
  serviceMode?: string | null;
  entryPoint?: string | null;
  contextSnapshot?: LiveSessionContextSnapshot | null;
  status: string;
  createdAt: string;
}

interface LiveSessionActive {
  id: string;
  conversationId: string | null;
  visitorId: string | null;
  language: string | null;
  serviceMode?: string | null;
  entryPoint?: string | null;
  contextSnapshot?: LiveSessionContextSnapshot | null;
  status: string;
  createdAt: string;
}

interface LiveMessage {
  id: string;
  sessionId: string;
  role: string;
  content: string;
  createdAt: string;
}

interface LiveSessionDetail {
  session: {
    id: string;
    visitorId: string | null;
    language: string | null;
    serviceMode?: string | null;
    entryPoint?: string | null;
    contextSnapshot?: LiveSessionContextSnapshot | null;
    status: string;
    referenceCode?: string | null;
    createdAt?: string;
  };
  id: string;
  status: string;
  visitorId: string | null;
  messages: LiveMessage[];
  blocks: LiveBlock[];
}

interface LiveBlock {
  id: string;
  sessionId: string;
  blockType: string;
  payload: unknown;
  shared: boolean;
  sortOrder: number;
}

type FlightResult = FlightOffer;

function adminFetch(url: string, options: RequestInit = {}) {
  return fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      ...options.headers,
      "Content-Type": "application/json",
    },
  });
}

interface SearchLeg {
  origin: string;
  destination: string;
  date: string;
}

const defaultSeniorPreferences: SeniorPreferences = {
  priority: "comfort",
  connections: "one",
  bags: "checked",
  time: "day",
};

const seniorPriorityLabels: Record<SeniorPreferences["priority"], string> = {
  comfort: "Menos cansaco",
  fastest: "Menos tempo total",
  balanced: "Equilibrio",
  cheapest: "Menor preco",
};

const seniorConnectionLabels: Record<SeniorPreferences["connections"], string> = {
  none: "Sem conexao",
  one: "No maximo 1 conexao",
  any: "Pode comparar tudo",
};

const seniorBagLabels: Record<SeniorPreferences["bags"], string> = {
  checked: "Com mala despachada",
  carry: "Com bagagem de mao",
  flexible: "Bagagem flexivel",
};

const seniorTimeLabels: Record<SeniorPreferences["time"], string> = {
  day: "Evitar madrugada",
  any: "Qualquer horario",
};

function getTripTypeLabel(tripType: "round_trip" | "one_way" | "multi_city") {
  if (tripType === "one_way") return "Somente ida";
  if (tripType === "multi_city") return "Multi-cidades";
  return "Ida e volta";
}

function LiveSalesPanel() {
  const [requests, setRequests] = useState<LiveSessionRequest[]>([]);
  const [activeSessions, setActiveSessions] = useState<LiveSessionActive[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [sessionDetail, setSessionDetail] = useState<LiveSessionDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [sessionsPanelOpen, setSessionsPanelOpen] = useState(true);

  const [tripType, setTripType] = useState<"round_trip" | "one_way" | "multi_city">("round_trip");
  const [searchOrigin, setSearchOrigin] = useState("");
  const [searchDestination, setSearchDestination] = useState("");
  const [searchDate, setSearchDate] = useState("");
  const [searchReturnDate, setSearchReturnDate] = useState("");
  const [searchPassengers, setSearchPassengers] = useState("1");
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [searchCabinClass, setSearchCabinClass] = useState("economy");
  const [workspaceModeOverride, setWorkspaceModeOverride] = useState<"standard" | "senior">("standard");
  const [manualSeniorPreferences, setManualSeniorPreferences] = useState<SeniorPreferences>(defaultSeniorPreferences);
  const [multiCityLegs, setMultiCityLegs] = useState<SearchLeg[]>([
    { origin: "", destination: "", date: "" },
    { origin: "", destination: "", date: "" },
  ]);
  const [searchingFlights, setSearchingFlights] = useState(false);
  const [flightResults, setFlightResults] = useState<FlightResult[]>([]);
  const [filterNonStop, setFilterNonStop] = useState(false);

  const [sharedBlockMap, setSharedBlockMap] = useState<Record<string, number>>({});
  const [togglingFlight, setTogglingFlight] = useState<string | null>(null);

  const [customPrices, setCustomPrices] = useState<Record<string, string>>({});
  const [editingPrice, setEditingPrice] = useState<string | null>(null);

  const [noteText, setNoteText] = useState("");
  const [sendingNote, setSendingNote] = useState(false);

  const [sendingPricingSummary, setSendingPricingSummary] = useState(false);

  const [liveMessage, setLiveMessage] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchedAt, setSearchedAt] = useState<string | null>(null);
  const [showSearchForm, setShowSearchForm] = useState(true);

  const liveMsgEndRef = useRef<HTMLDivElement>(null);
  const prefilledSessionRef = useRef<string | null>(null);
  const { t } = useI18n();

  // Media States
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [audioChunks, setAudioChunks] = useState<Blob[]>([]);
  const jitsiContainerRef = useRef<HTMLDivElement>(null);

  const startVideoCall = () => {
    setVideoModalOpen(true);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        const audioBlob = new Blob(chunks, { type: "audio/webm" });
        // Em um cenário real, faríamos upload aqui. Para o MVP, simularemos o envio.
        console.log("Audio extraído:", audioBlob);
        handleSendLiveMessage(`[Audio Message] ${t("admin.live_chat.voice_message")}`);
        setAudioChunks([]);
      };

      recorder.start();
      setMediaRecorder(recorder);
      setIsRecording(true);
    } catch (err) {
      console.error("Erro ao acessar microfone:", err);
    }
  };

  const stopRecording = () => {
    if (mediaRecorder && isRecording) {
      mediaRecorder.stop();
      setIsRecording(false);
      mediaRecorder.stream.getTracks().forEach(t => t.stop());
    }
  };

  const cancelRecording = () => {
    if (mediaRecorder && isRecording) {
      mediaRecorder.stop();
      setIsRecording(false);
      mediaRecorder.stream.getTracks().forEach(t => t.stop());
      setAudioChunks([]);
    }
  };

  const selectedSession = sessionDetail?.session;
  const effectiveServiceMode = selectedSession?.serviceMode === "senior" ? "senior" : selectedSession?.serviceMode === "standard" ? "standard" : workspaceModeOverride;
  const sessionContext = (selectedSession?.contextSnapshot || null) as LiveSessionContextSnapshot | null;
  const isSeniorLead = isSeniorServiceMode(effectiveServiceMode);
  const sessionTheme = getLiveSessionTheme(effectiveServiceMode);
  const seniorPreferences = useMemo(
    () => (selectedSession ? getSeniorPreferencesFromContext(sessionContext) : manualSeniorPreferences),
    [manualSeniorPreferences, selectedSession, sessionContext],
  );
  const sessionSummaryItems = useMemo(
    () => {
      if (selectedSession) {
        return buildSeniorSessionSummary(sessionContext);
      }

      if (!isSeniorLead) {
        return [];
      }

      const routeValue = tripType === "multi_city"
        ? `${multiCityLegs.filter((leg) => leg.origin && leg.destination).length || 0} trechos montados`
        : searchOrigin && searchDestination
          ? `${searchOrigin} -> ${searchDestination}`
          : "Defina origem e destino";

      return [
        { label: "Viagem", value: getTripTypeLabel(tripType) },
        { label: "Rota", value: routeValue },
        { label: "Prioridade", value: seniorPriorityLabels[seniorPreferences.priority] },
        { label: "Filtro senior", value: seniorConnectionLabels[seniorPreferences.connections] },
      ];
    },
    [isSeniorLead, multiCityLegs, searchDestination, searchOrigin, selectedSession, seniorPreferences.connections, seniorPreferences.priority, sessionContext, tripType],
  );
  const seniorAgentTips = useMemo(
    () => {
      if (!isSeniorLead) return [];
      if (selectedSession) return buildSeniorAgentTips(sessionContext);

      return [
        "Comece recomendando 3 opcoes: a mais calma, a mais rapida e a mais economica dentro do perfil.",
        "Explique conexao, tempo de espera e bagagem antes de falar em tarifa e regras finas.",
        "Evite jogar muitos filtros na frente. Primeiro oriente, depois abra os detalhes.",
      ];
    },
    [isSeniorLead, selectedSession, sessionContext],
  );
  const seniorQuickReplies = useMemo(
    () => (isSeniorLead ? buildSeniorQuickReplies(sessionContext) : []),
    [isSeniorLead, sessionContext],
  );
  const seniorFlightRanking = useMemo(
    () => (isSeniorLead ? buildSeniorRecommendations(flightResults, seniorPreferences) : null),
    [flightResults, isSeniorLead, seniorPreferences],
  );
  const orderedFlightResults = useMemo(
    () => (seniorFlightRanking ? seniorFlightRanking.rankedFlights.map((item) => item.flight) : flightResults),
    [flightResults, seniorFlightRanking],
  );
  const recommendationMap = useMemo(() => {
    const next = new Map<string, { kind: SeniorRecommendationKind; reasonLine: string }>();
    seniorFlightRanking?.recommendations.forEach((item) => {
      next.set(item.flight.id, { kind: item.kind, reasonLine: item.insight.reasonLine });
    });
    return next;
  }, [seniorFlightRanking]);
  const showSeniorWorkspacePreview = isSeniorLead && !selectedSessionId;

  const updateMultiLeg = (index: number, field: keyof SearchLeg, value: string) => {
    setMultiCityLegs((prev) => prev.map((leg, i) => i === index ? { ...leg, [field]: value } : leg));
  };

  const addMultiLeg = () => {
    if (multiCityLegs.length < 5) {
      setMultiCityLegs((prev) => [...prev, { origin: "", destination: "", date: "" }]);
    }
  };

  const removeMultiLeg = (index: number) => {
    if (multiCityLegs.length > 2) {
      setMultiCityLegs((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const fetchLists = useCallback(async () => {
    try {
      const [reqRes, actRes] = await Promise.all([
        adminFetch("/api/live-sessions/admin/requests"),
        adminFetch("/api/live-sessions/admin/active"),
      ]);
      if (reqRes.ok) setRequests(await reqRes.json());
      if (actRes.ok) setActiveSessions(await actRes.json());
    } catch {} finally {
      setLoadingList(false);
    }
  }, []);

  const fetchSessionDetail = useCallback(async () => {
    if (!selectedSessionId) return;
    try {
      const res = await adminFetch(`/api/live-sessions/admin/${selectedSessionId}`);
      if (res.ok) {
        const data = await res.json();
        setSessionDetail(data);
        const blockMap: Record<string, number> = {};
        if (data.blocks) {
          for (const block of data.blocks) {
            if (block.shared && block.blockType === "search_results") {
              const payload = block.payload as { flights?: FlightResult[] };
              if (payload?.flights?.[0]?.id) {
                blockMap[payload.flights[0].id] = block.id;
              }
            }
          }
        }
        setSharedBlockMap(blockMap);
      }
    } catch {}
  }, [selectedSessionId]);

  useEffect(() => {
    fetchLists();
    const interval = setInterval(fetchLists, 5000);
    return () => clearInterval(interval);
  }, [fetchLists]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const requestedSession = new URLSearchParams(window.location.search).get("session");
    if (!requestedSession) return;
    setSelectedSessionId(requestedSession);
  }, []);

  useEffect(() => {
    if (selectedSessionId) {
      fetchSessionDetail();
      const interval = setInterval(fetchSessionDetail, 3000);
      return () => clearInterval(interval);
    }
  }, [selectedSessionId, fetchSessionDetail]);

  useEffect(() => {
    if (!selectedSessionId || prefilledSessionRef.current === selectedSessionId || !sessionContext) {
      return;
    }

    if (sessionContext.tripType === "multi-city") {
      setTripType("multi_city");
    } else if (sessionContext.tripType === "one-way") {
      setTripType("one_way");
    } else {
      setTripType("round_trip");
    }

    if (sessionContext.origin) setSearchOrigin(sessionContext.origin);
    if (sessionContext.destination) setSearchDestination(sessionContext.destination);
    if (sessionContext.date) setSearchDate(sessionContext.date);
    if (sessionContext.returnDate) setSearchReturnDate(sessionContext.returnDate);
    if (sessionContext.passengers) setSearchPassengers(sessionContext.passengers);
    if (sessionContext.cabinClass) setSearchCabinClass(sessionContext.cabinClass);

    prefilledSessionRef.current = selectedSessionId;
  }, [selectedSessionId, sessionContext]);

  useEffect(() => {
    liveMsgEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [sessionDetail?.messages]);

  const handleAcceptSession = async (id: string) => {
    try {
      const res = await adminFetch(`/api/live-sessions/admin/${id}/accept`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      if (res.ok) {
        await fetchLists();
        setSelectedSessionId(id);
      }
    } catch {}
  };

  const handleSearchFlights = async () => {
    if (tripType === "multi_city") {
      const validLegs = multiCityLegs.filter((l) => l.origin && l.destination && l.date);
      if (validLegs.length < 2) return;
      setSearchingFlights(true);
      setFlightResults([]);
      try {
        const params = new URLSearchParams({
          passengers: (adults + children + infants).toString(),
          adults: adults.toString(),
          children: children.toString(),
          infants: infants.toString(),
          cabinClass: searchCabinClass,
          tripType: "multi-city",
          legs: JSON.stringify(validLegs.map((l) => ({
            origin: l.origin,
            destination: l.destination,
            date: l.date,
          }))),
          nonStop: filterNonStop.toString(),
        });
        let res = await adminFetch(`/api/live-sessions/admin/search-flights?${params}`);
        if (res.status === 401) {
          res = await fetch(`/api/flights/search?${params}`, { credentials: "include" });
        }
        if (res.ok) {
          const data = await res.json();
          setFlightResults(Array.isArray(data) ? data : data.offers || data.flights || []);
          setSearchedAt(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
          setShowSearchForm(false);
        } else {
          setSearchError(`Fonte de voos respondeu ${res.status}. Tente de novo; o chat continua utilizável.`);
        }
      } catch (err) { setSearchError("Falha de conexão com a fonte de voos. Tente de novo; o chat continua utilizável."); } finally {
        setSearchingFlights(false);
      }
    } else {
      if (!searchOrigin.trim() || !searchDestination.trim() || !searchDate) return;
      setSearchingFlights(true);
      setFlightResults([]);
      try {
        const params = new URLSearchParams({
          origin: searchOrigin.trim(),
          destination: searchDestination.trim(),
          date: searchDate,
          passengers: (adults + children + infants).toString(),
          adults: adults.toString(),
          children: children.toString(),
          infants: infants.toString(),
          cabinClass: searchCabinClass,
          tripType: tripType === "round_trip" ? "round-trip" : "one-way",
          nonStop: filterNonStop.toString(),
        });
        if (tripType === "round_trip" && searchReturnDate) {
          params.set("returnDate", searchReturnDate);
        }
        let res = await adminFetch(`/api/live-sessions/admin/search-flights?${params}`);
        if (res.status === 401) {
          res = await fetch(`/api/flights/search?${params}`, { credentials: "include" });
        }
        if (res.ok) {
          const data = await res.json();
          setFlightResults(Array.isArray(data) ? data : data.offers || data.flights || []);
          setSearchedAt(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
          setShowSearchForm(false);
        } else {
          setSearchError(`Fonte de voos respondeu ${res.status}. Tente de novo; o chat continua utilizável.`);
        }
      } catch (err) { setSearchError("Falha de conexão com a fonte de voos. Tente de novo; o chat continua utilizável."); } finally {
        setSearchingFlights(false);
      }
    }
  };

  const getFlightPrice = (flight: FlightResult): number => {
    const custom = customPrices[flight.id];
    if (custom && !isNaN(parseFloat(custom))) return parseFloat(custom);
    return flight.price;
  };

  const getSearchParams = () => {
    if (tripType === "multi_city") {
      return { tripType: "multi-city", legs: multiCityLegs.filter((l) => l.origin && l.destination && l.date) };
    }
    const params: Record<string, string> = { origin: searchOrigin, destination: searchDestination, date: searchDate };
    if (tripType === "round_trip" && searchReturnDate) {
      params.returnDate = searchReturnDate;
    }
    return params;
  };

  const getFlightLabel = (f: FlightResult): string => {
    const orig = f.originCode || f.originCity || searchOrigin;
    const dest = f.destinationCode || f.destinationCity || searchDestination;
    return `${f.airline} ${f.flightNumber} (${orig} → ${dest})`;
  };

  const handleToggleShare = async (flight: FlightResult) => {
    if (!selectedSessionId || togglingFlight) return;
    setTogglingFlight(flight.id);
    const existingBlockId = sharedBlockMap[flight.id];
    try {
      if (existingBlockId) {
        const res = await adminFetch(`/api/live-sessions/admin/blocks/${existingBlockId}`, {
          method: "PATCH",
          body: JSON.stringify({ shared: false }),
        });
        if (res.ok) {
          setSharedBlockMap((prev) => {
            const next = { ...prev };
            delete next[flight.id];
            return next;
          });
          await fetchSessionDetail();
        }
      } else {
        const clientPrice = getFlightPrice(flight);
        const flightForClient = { ...flight, price: clientPrice };
        const guidance = buildSharedFlightGuidance(flightForClient, effectiveServiceMode, sessionContext);
        const res = await adminFetch(`/api/live-sessions/admin/${selectedSessionId}/blocks`, {
          method: "POST",
          body: JSON.stringify({
            blockType: "search_results",
            payload: {
              flights: [flightForClient],
              searchParams: getSearchParams(),
              guidance,
            },
            shared: true,
          }),
        });
        if (res.ok) {
          const block = await res.json();
          setSharedBlockMap((prev) => ({ ...prev, [flight.id]: block.id }));
          await fetchSessionDetail();
        }
      }
    } catch {} finally {
      setTogglingFlight(null);
    }
  };

  const handleUpdateSharedPrice = async (flight: FlightResult) => {
    const blockId = sharedBlockMap[flight.id];
    if (!blockId) return;
    const clientPrice = getFlightPrice(flight);
    const flightForClient = { ...flight, price: clientPrice };
    const guidance = buildSharedFlightGuidance(flightForClient, effectiveServiceMode, sessionContext);
    try {
      await adminFetch(`/api/live-sessions/admin/blocks/${blockId}`, {
        method: "PATCH",
        body: JSON.stringify({
          payload: {
            flights: [flightForClient],
            searchParams: getSearchParams(),
            guidance,
          },
        }),
      });
      await fetchSessionDetail();
    } catch {}
  };

  const handleSendNote = async () => {
    if (!noteText.trim() || !selectedSessionId || sendingNote) return;
    setSendingNote(true);
    try {
      await adminFetch(`/api/live-sessions/admin/${selectedSessionId}/blocks`, {
        method: "POST",
        body: JSON.stringify({
          blockType: "custom_note",
          payload: { text: noteText.trim() },
          shared: true,
        }),
      });
      setNoteText("");
      await fetchSessionDetail();
    } catch {} finally {
      setSendingNote(false);
    }
  };

  const handleSendPricingSummary = async () => {
    if (!selectedSessionId || sendingPricingSummary) return;
    setSendingPricingSummary(true);
    const sharedFlightIds = Object.keys(sharedBlockMap);
    const sharedFlightsList = flightResults.filter((f) => sharedFlightIds.includes(f.id));
    const items = sharedFlightsList.map((f) => ({
      label: getFlightLabel(f),
      value: getFlightPrice(f),
      currency: f.currency,
    }));
    const total = items.reduce((sum, i) => sum + i.value, 0);
    const currency = sharedFlightsList[0]?.currency || "USD";
    try {
      await adminFetch(`/api/live-sessions/admin/${selectedSessionId}/blocks`, {
        method: "POST",
        body: JSON.stringify({
          blockType: "pricing",
          payload: {
            items: items.map((i) => ({ label: i.label, value: `${i.currency} ${i.value.toFixed(2)}` })),
            totalAmount: total.toFixed(2),
            currency,
          },
          shared: true,
        }),
      });
      await fetchSessionDetail();
    } catch {} finally {
      setSendingPricingSummary(false);
    }
  };

  const handleSendLiveMessage = async (content?: string) => {
    const messageText = content || liveMessage.trim();
    if (!messageText || !selectedSessionId || sendingMessage) return;
    setSendingMessage(true);
    try {
      await adminFetch(`/api/live-sessions/admin/${selectedSessionId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: messageText }),
      });
      if (!content) setLiveMessage("");
      await fetchSessionDetail();
    } catch {} finally {
      setSendingMessage(false);
    }
  };

  /* Rodada 11: handleSpeakThroughMia removido — código morto exclusivo
     da Mia (nenhum botão o chamava) e logava "[Mia Speak]" no chat. A
     voz do visitante continua pelo fluxo do Terminal Senior. */

  const handleUseQuickReply = (message: string) => {
    setLiveMessage(message);
  };

  const handleCloseSession = async () => {
    if (!selectedSessionId) return;
    try {
      await adminFetch(`/api/live-sessions/admin/${selectedSessionId}/close`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setSelectedSessionId(null);
      setSessionDetail(null);
      setFlightResults([]);
      setSharedBlockMap({});
      setCustomPrices({});
      setChatOpen(false);
      prefilledSessionRef.current = null;
      await fetchLists();
    } catch {}
  };

  const formatTime = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return dateStr;
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch {
      return dateStr;
    }
  };

  const sharedCount = Object.keys(sharedBlockMap).length;
  const sharedTotal = flightResults
    .filter((f) => sharedBlockMap[f.id])
    .reduce((sum, f) => sum + getFlightPrice(f), 0);
  const sharedCurrency = flightResults.find((f) => sharedBlockMap[f.id])?.currency || "USD";
  const unreadCount = chatOpen ? 0 : (sessionDetail?.messages?.length || 0);
  const totalSessions = requests.length + activeSessions.length;

  const canSearchMultiCity = tripType === "multi_city" && multiCityLegs.filter((l) => l.origin && l.destination && l.date).length >= 2;
  const canSearchStandard = tripType !== "multi_city" && searchOrigin && searchDestination && searchDate;

  /* ===== Reforma Espaço de Vendas 2026-12-09 — terminal do vendedor ===== */
  const [ownerMode, setOwnerMode] = useState<"human" | "ai">("human");
  const [queueSearch, setQueueSearch] = useState("");
  const [queueFilter, setQueueFilter] = useState<"all" | "unassigned" | "ai" | "sla">("all");
  const [sortMode, setSortMode] = useState<"value" | "price" | "duration" | "arrival">("value");
  const [filterMaxOneStop, setFilterMaxOneStop] = useState(false);
  const [filterBagIncluded, setFilterBagIncluded] = useState(false);
  const [filterRefundable, setFilterRefundable] = useState(false);
  const [airlineFilter, setAirlineFilter] = useState("all");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [focusIdx, setFocusIdx] = useState(0);
  const [rightRailOpen, setRightRailOpen] = useState(true);
  const [activityLog, setActivityLog] = useState<{ at: string; text: string }[]>([]);
  const [nowTick, setNowTick] = useState(Date.now());
  const chatInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const logActivity = useCallback((text: string) => {
    setActivityLog((prev) => [{ at: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), text }, ...prev].slice(0, 30));
  }, []);

  const handoffTo = (mode: "human" | "ai") => {
    if (mode === ownerMode) return;
    setOwnerMode(mode);
    logActivity(mode === "ai" ? "Sessão passada para o Dot Vendas (IA) — fechamento continua com o Michel" : "Michel assumiu a sessão (humano)");
  };

  const US_AIRPORTS = new Set(["EWR","JFK","LGA","MIA","FLL","MCO","ATL","ORD","DFW","IAH","LAX","SFO","BOS","IAD","DCA","CLT","PHL","DTW","MSP","DEN","PHX","LAS","SEA","SLC","BWI","TPA","SAN","PDX","AUS","BNA","STL","MCI","IND","CMH","PIT","CLE","CVG","MKE","SAT","SMF","SJC","OAK","HNL","ANC","SJU","PVD","BDL","ALB","BUF","ROC","SYR","ORF","RIC","JAX","PBI","RSW","MSY","MEM","BHM","OKC","TUL","ABQ","TUS","ELP","BOI","RNO","FAT","PSP","SBA","MRY","EUG","GEG","MSO","BZN","JAC","IDA","FAR","BIS","RAP","DSM","OMA","ICT","LIT","XNA","SGF","TYS","HSV","CHA","GSP","CHS","SAV","MYR","ILM","AVL","TRI","LEX","SDF","EVV","FWA","GRR","LAN","AZO","TVC","MSN","GRB","ATW","DLH","RST","CID","DBQ","MLI","PIA","SPI","BMI","CMI","FSD","LNK","GRI","HYS","DDC","GCK","SLN","FOE","MHK","LAW","SWO","FSM","TXK","SHV","AEX","LFT","BTR","JAN","GPT","MOB","VPS","ECP","TLH","GNV","DAB","MLB","SRQ","PIE","PGD","EYW","MTH","APF","OCF","LEE","ISM","ORL","SFB","LAL","GIF","BOW","HWO","OPF","TMB","MIA"]);
  const isDomesticRoute = (f: FlightResult) => {
    const o = (f.originCode || searchOrigin || "").toUpperCase();
    const d = (f.destinationCode || searchDestination || "").toUpperCase();
    return US_AIRPORTS.has(o) && US_AIRPORTS.has(d);
  };
  const agencyFeeTotal = (f: FlightResult) => {
    const pax = Math.max(1, adults + children + infants);
    return isDomesticRoute(f) ? 40 * Math.min(pax, 4) : 75 * pax;
  };
  const durationMinutes = (f: FlightResult): number => {
    const d = f.duration || "";
    const iso = d.match(/PT(?:(\d+)H)?(?:(\d+)M)?/);
    if (iso && (iso[1] || iso[2])) return Number(iso[1] || 0) * 60 + Number(iso[2] || 0);
    const hm = d.match(/(\d+)\s*h\s*(\d+)?/i);
    if (hm) return Number(hm[1]) * 60 + Number(hm[2] || 0);
    const dep = new Date(f.departureTime).getTime();
    const arr = new Date(f.arrivalTime).getTime();
    return arr > dep ? Math.round((arr - dep) / 60000) : Number.MAX_SAFE_INTEGER;
  };
  const fmtDuration = (mins: number) => (mins >= Number.MAX_SAFE_INTEGER ? "indisponível" : `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, "0")}`);
  const dayOffset = (f: FlightResult) => {
    const dep = new Date(f.departureTime); const arr = new Date(f.arrivalTime);
    if (isNaN(dep.getTime()) || isNaN(arr.getTime())) return 0;
    const a = Date.UTC(dep.getFullYear(), dep.getMonth(), dep.getDate());
    const b = Date.UTC(arr.getFullYear(), arr.getMonth(), arr.getDate());
    return Math.round((b - a) / 86400000);
  };
  const allianceOf = (f: FlightResult): string => {
    const name = `${f.airline} ${f.slices?.[0]?.segments?.[0]?.carrierCode || ""}`.toLowerCase();
    if (/(united| ua\b|lufthansa|swiss|austrian|brussels|air canada|copa|avianca|tap|turkish|ana|asiana|air china|singapore|thai|lot|aegean|scandinavian|sas|ethiopian|egyptair|air india|air new zealand|eva|shenzhen|croatia)/.test(name)) return "Star Alliance";
    if (/(american| aa\b|british airways|iberia|latam|qatar|cathay|japan airlines|jal|qantas|finnair|royal jordanian|malaysia|srilankan|alaska|royal air maroc|fiji)/.test(name)) return "oneworld";
    if (/(delta| dl\b|air france|klm|aeromexico|korean|china eastern|china airlines|garuda|kenya|middle east|saudia|tarom|vietnam|virgin atlantic|argolineas|aerolineas|scandinavian)/.test(name)) return "SkyTeam";
    return "indisponível";
  };
  const bagSummary = (f: FlightResult): { label: string; checkedIncluded: boolean; known: boolean } => {
    const bags = f.passengers?.[0]?.baggages || [];
    if (!bags.length) return { label: "bagagem: confirmar", checkedIncluded: false, known: false };
    const checked = bags.filter((b) => /checked|hold/i.test(b.type)).reduce((s, b) => s + b.quantity, 0);
    const carry = bags.filter((b) => /carry|cabin|hand/i.test(b.type)).reduce((s, b) => s + b.quantity, 0);
    const parts: string[] = [];
    if (carry > 0) parts.push(`mão ×${carry} incl.`);
    parts.push(checked > 0 ? `despachada ×${checked} incl.` : "despachada: confirmar");
    return { label: parts.join(" · "), checkedIncluded: checked > 0, known: true };
  };
  const fareBrandOf = (f: FlightResult) => f.passengers?.[0]?.fareBrandName || "confirmar";
  const isExpired = (f: FlightResult) => !!f.expiresAt && new Date(f.expiresAt).getTime() < nowTick;
  const layoverLabel = (f: FlightResult): string => {
    if (!f.stops) return "direto";
    const segs = f.slices?.[0]?.segments || [];
    if (segs.length > 1) {
      const waits: string[] = [];
      for (let i = 0; i < segs.length - 1; i++) {
        const arr = new Date(segs[i].arrivalTime).getTime();
        const dep = new Date(segs[i + 1].departureTime).getTime();
        const wait = dep > arr ? fmtDuration(Math.round((dep - arr) / 60000)) : "confirmar";
        waits.push(`${segs[i].destinationCode} · espera ${wait}`);
      }
      return `${f.stops} ${f.stops === 1 ? "parada" : "paradas"} ${waits.join(" + ")}`;
    }
    return `${f.stops} ${f.stops === 1 ? "parada" : "paradas"} · conexão confirmar`;
  };
  const conditionLabel = (c?: { allowed: boolean; penaltyAmount?: string; penaltyCurrency?: string } | null) => {
    if (!c) return "confirmar na regra da tarifa";
    if (!c.allowed) return "não permitido";
    return c.penaltyAmount ? `permitido · multa ${c.penaltyCurrency || "USD"} ${Number(c.penaltyAmount).toFixed(2)} + diferença` : "permitido · ver regra completa";
  };

  const airlineOptions = useMemo(() => Array.from(new Set(flightResults.map((f) => f.airline))).sort(), [flightResults]);
  const visibleFlights = useMemo(() => {
    let list = [...orderedFlightResults];
    if (filterNonStop) list = list.filter((f) => f.stops === 0);
    if (filterMaxOneStop) list = list.filter((f) => f.stops <= 1);
    if (filterBagIncluded) list = list.filter((f) => bagSummary(f).checkedIncluded);
    if (filterRefundable) list = list.filter((f) => f.conditions?.refundBeforeDeparture?.allowed);
    if (airlineFilter !== "all") list = list.filter((f) => f.airline === airlineFilter);
    const price = (f: FlightResult) => getFlightPrice(f);
    if (sortMode === "price") list.sort((a, b) => price(a) - price(b));
    else if (sortMode === "duration") list.sort((a, b) => durationMinutes(a) - durationMinutes(b));
    else if (sortMode === "arrival") list.sort((a, b) => new Date(a.arrivalTime).getTime() - new Date(b.arrivalTime).getTime());
    else if (!seniorFlightRanking) list.sort((a, b) => price(a) / 100 + durationMinutes(a) / 60 + a.stops * 4 - (price(b) / 100 + durationMinutes(b) / 60 + b.stops * 4));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderedFlightResults, filterNonStop, filterMaxOneStop, filterBagIncluded, filterRefundable, airlineFilter, sortMode, customPrices, seniorFlightRanking]);

  const bestPriceId = useMemo(() => (visibleFlights.length ? [...visibleFlights].sort((a, b) => getFlightPrice(a) - getFlightPrice(b))[0].id : null), [visibleFlights, customPrices]);
  const fastestId = useMemo(() => (visibleFlights.length ? [...visibleFlights].sort((a, b) => durationMinutes(a) - durationMinutes(b))[0].id : null), [visibleFlights]);

  const toggleCompare = (id: string) => setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(-4)));

  const shareFlightGuarded = async (f: FlightResult) => {
    if (isExpired(f)) { logActivity(`Compartilhamento bloqueado: tarifa ${f.airline} ${f.flightNumber} expirada — reconferir`); return; }
    await handleToggleShare(f);
    logActivity(`Oferta ${f.airline} ${f.flightNumber} ${sharedBlockMap[f.id] ? "removida do compartilhamento" : "compartilhada com o cliente"}`);
  };

  const tierFlights = useMemo(() => {
    if (!visibleFlights.length) return [] as { tier: string; flight: FlightResult }[];
    const byPrice = [...visibleFlights].sort((a, b) => getFlightPrice(a) - getFlightPrice(b));
    const econ = byPrice[0];
    const comfort = [...visibleFlights].sort((a, b) => a.stops - b.stops || durationMinutes(a) - durationMinutes(b))[0];
    const mid = visibleFlights.find((f) => f.id !== econ.id && f.id !== comfort.id) || byPrice[Math.min(1, byPrice.length - 1)];
    const tiers = [
      { tier: "Opção 1 — Econômica", flight: econ },
      { tier: "Opção 2 — Custo-benefício", flight: mid },
      { tier: "Opção 3 — Conforto", flight: comfort },
    ];
    const seen = new Set<string>();
    return tiers.filter((x) => (seen.has(x.flight.id) ? false : (seen.add(x.flight.id), true)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleFlights, customPrices]);

  const handleSendTiers = async () => {
    if (!selectedSessionId || !tierFlights.length) return;
    for (const { flight } of tierFlights) {
      if (!sharedBlockMap[flight.id] && !isExpired(flight)) await handleToggleShare(flight);
    }
    const lines = tierFlights.map(({ tier, flight }) => {
      const bag = bagSummary(flight);
      const bagService = flight.availableServices?.find((s) => /bag/i.test(s.type));
      const checkedPrice = bag.checkedIncluded
        ? `${flight.currency} ${getFlightPrice(flight).toFixed(2)} (mala incluída)`
        : bagService
          ? `${flight.currency} ${(getFlightPrice(flight) + Number(bagService.totalAmount)).toFixed(2)} (com mala)`
          : "com mala: confirmar";
      return `${tier}: ${flight.airline} ${flight.flightNumber} ${flight.originCode || searchOrigin} → ${flight.destinationCode || searchDestination} · ${flight.currency} ${getFlightPrice(flight).toFixed(2)} só mão · ${checkedPrice} · ${bag.label}`;
    });
    setLiveMessage(`Preparei 3 opções pra você:\n${lines.join("\n")}\nPreços reconfirmados antes de fechar. Qual combina mais com você?`);
    logActivity("3 opções (tiers) compartilhadas; texto pronto no chat para revisão do vendedor");
  };

  const copilot = useMemo(() => {
    const best = tierFlights[0]?.flight;
    if (!selectedSessionId) return { next: "Selecione ou aceite uma sessão da fila para começar o atendimento.", objection: "—", draft: "" };
    if (!flightResults.length) return { next: "Confirmar rota, datas e passageiros com o cliente e rodar a busca.", objection: "Cliente sem datas fechadas → oferecer 2–3 datas próximas com preço real.", draft: "Oi! Para eu achar o melhor preço, me confirma: cidade de saída, destino, datas (ida e volta?) e quantos passageiros?" };
    if (!best) return { next: "Ajustar filtros — nenhuma oferta visível com os filtros atuais.", objection: "—", draft: "" };
    const objection = best.stops > 0
      ? `Espera/conexão (${layoverLabel(best)}) → destacar preço total e oferecer a opção mais rápida como Opção 3.`
      : "Preço → mostrar as 3 opções com mala e sem mala, sem esconder taxa.";
    return {
      next: `Enviar ${best.airline} ${best.flightNumber} (${best.currency} ${getFlightPrice(best).toFixed(2)}) como Opção 1 e perguntar a data de volta.`,
      objection,
      draft: `Achei uma opção ótima pra você: ${best.airline}, ${best.originCode || searchOrigin} → ${best.destinationCode || searchDestination} por ${best.currency} ${getFlightPrice(best).toFixed(2)}${best.stops ? `, ${layoverLabel(best)}` : ", voo direto"}. Quer que eu segure essa tarifa enquanto você decide?`,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSessionId, flightResults, tierFlights, customPrices]);

  const waitingMinutes = selectedSession?.createdAt ? Math.max(0, Math.floor((nowTick - new Date(selectedSession.createdAt).getTime()) / 60000)) : null;
  const slaRemainingSec = selectedSession?.createdAt ? Math.max(0, 300 - Math.floor((nowTick - new Date(selectedSession.createdAt).getTime()) / 1000)) : null;
  const slaLabel = slaRemainingSec === null ? "—" : `${String(Math.floor(slaRemainingSec / 60)).padStart(2, "0")}:${String(slaRemainingSec % 60).padStart(2, "0")}`;
  const slaClass = slaRemainingSec === null ? "text-slate-300" : slaRemainingSec < 60 ? "text-red-400" : slaRemainingSec < 180 ? "text-amber-400" : "text-emerald-400";

  const queueItems = useMemo(() => {
    const req = requests.map((s) => ({ ...s, kind: "request" as const }));
    const act = activeSessions.map((s) => ({ ...s, kind: "active" as const }));
    let list = [...req, ...act];
    if (queueSearch.trim()) {
      const q = queueSearch.trim().toLowerCase();
      list = list.filter((s) => `${s.id} ${s.visitorId || ""} ${s.contextSnapshot?.origin || ""} ${s.contextSnapshot?.destination || ""}`.toLowerCase().includes(q));
    }
    if (queueFilter === "unassigned") list = list.filter((s) => s.kind === "request");
    if (queueFilter === "ai") list = list.filter((s) => s.id === selectedSessionId && ownerMode === "ai");
    if (queueFilter === "sla") list = list.filter((s) => Date.now() - new Date(s.createdAt).getTime() > 180000);
    return list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [requests, activeSessions, queueSearch, queueFilter, selectedSessionId, ownerMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      const key = e.key.toLowerCase();
      if (key === "j") setFocusIdx((i) => Math.min(i + 1, Math.max(0, visibleFlights.length - 1)));
      else if (key === "k") setFocusIdx((i) => Math.max(i - 1, 0));
      else if (key === "enter" && visibleFlights[focusIdx]) setExpandedId((cur) => (cur === visibleFlights[focusIdx].id ? null : visibleFlights[focusIdx].id));
      else if (key === "a") handoffTo("human");
      else if (key === "h") handoffTo("ai");
      else if (key === "c") setCompareOpen((v) => !v);
      else if (key === "s" && visibleFlights[focusIdx]) void shareFlightGuarded(visibleFlights[focusIdx]);
      else if (["1", "2", "3"].includes(key)) { const t = tierFlights[Number(key) - 1]; if (t) void shareFlightGuarded(t.flight); }
      else if (key === "/") { e.preventDefault(); chatInputRef.current?.focus(); }
      else if (key === "escape") { setExpandedId(null); setCompareOpen(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleFlights, focusIdx, tierFlights, ownerMode, sharedBlockMap, selectedSessionId]);

  const chipCls = "inline-flex items-center gap-1 border border-[#26315C] rounded-[5px] px-2 py-0.5 text-[11px] text-[#A9B6D8] whitespace-nowrap";
  const btnCls = "border border-[#26315C] bg-[#171F3D] hover:border-[#FA5F52] text-slate-100 rounded-[5px] px-2.5 py-1.5 text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed";
  const coralBtnCls = "border border-[#FA5F52] bg-[#FA5F52] hover:bg-[#E2483D] text-white rounded-[5px] px-2.5 py-1.5 text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed";
  const kvRow = (label: string, value: string) => (
    <div className="flex items-center justify-between gap-3 py-1 text-xs text-[#A9B6D8]"><span>{label}</span><b className="text-slate-50 text-right">{value}</b></div>
  );

  return (
    <div className="h-full min-h-0 bg-[#070B18] text-slate-50 overflow-hidden flex flex-col tabular-nums rounded-[5px]">
      {/* ===== Top bar: presença humano ⇄ IA dot, SLA ===== */}
      <div className="min-h-[52px] flex flex-nowrap overflow-x-auto items-center gap-2 px-3 py-2 bg-gradient-to-r from-[#0D1430] to-[#131C40] border-b border-[#26315C]">
        <div className="leading-tight">
          <p className="font-extrabold tracking-wide text-sm">MICHEL'S <span className="text-[#FA5F52]">TRAVEL</span></p>
          <p className="text-[10px] tracking-[0.18em] text-[#A9B6D8] font-semibold">TERMINAL DE VENDAS · LIVE CHAT</p>
        </div>
        <span className={chipCls}><span className="h-2 w-2 rounded-full bg-emerald-400" /> Sessão <b className="text-white">{selectedSessionId ? `#${String(selectedSessionId).slice(0, 8)}` : "nenhuma"}</b></span>
        <span className={chipCls}>SLA <b className={slaClass}>{slaLabel}</b></span>
        <span className={`${chipCls} hidden xl:inline-flex`}>Cliente aguardando <b className="text-white">{waitingMinutes === null ? "—" : `há ${waitingMinutes} min`}</b></span>
        <span className={`${chipCls} hidden xl:inline-flex`}>{effectiveServiceMode === "senior" ? "CONCIERGE SÊNIOR" : "STANDARD"}</span>
        <div className="flex-1" />
        <div className="flex items-center gap-2 bg-[#111830] border border-[#26315C] rounded-[5px] px-2.5 py-1.5">
          <span className="h-7 w-7 rounded-[5px] bg-[#3D4EAB] grid place-items-center font-extrabold text-[11px] text-white">MS</span>
          <span className="leading-tight"><b className="text-xs">Michel</b><br /><small className="text-[#A9B6D8]">humano {ownerMode === "human" ? "· dono da sessão" : "· online"}</small></span>
          <span className="text-[#7E8DB8]">⇄</span>
          <span className="h-7 w-7 rounded-[5px] bg-[#0E3A52] grid place-items-center font-extrabold text-[11px] text-[#4DC9FF]">AI</span>
          <span className="leading-tight"><b className="text-xs">Dot Vendas</b><br /><small className="text-[#A9B6D8]">{ownerMode === "ai" ? "dono da sessão · copiloto" : "copiloto · sugerindo"}</small></span>
          {ownerMode === "human" ? (
            <button type="button" className={btnCls} onClick={() => handoffTo("ai")} data-testid="button-handoff-ai">Passar p/ IA</button>
          ) : (
            <button type="button" className={coralBtnCls} onClick={() => handoffTo("human")} data-testid="button-handoff-human">Assumir (Michel)</button>
          )}
        </div>
        {selectedSessionId && (
          <div className="flex items-center gap-1">
            <button type="button" className={btnCls} onClick={startVideoCall}><Video className="h-3.5 w-3.5 inline mr-1" />{t("admin.live_chat.video_call")}</button>
            {isRecording ? (
              <>
                <span className="flex h-2 w-2 rounded-full bg-red-500 animate-ping" />
                <button type="button" className={btnCls} onClick={stopRecording}><Square className="h-3 w-3 inline" /></button>
                <button type="button" className={btnCls} onClick={cancelRecording}><X className="h-3 w-3 inline" /></button>
              </>
            ) : (
              <button type="button" className={btnCls} onClick={startRecording}><Mic className="h-3.5 w-3.5 inline mr-1" />{t("admin.live_chat.audio")}</button>
            )}
            <button type="button" className={btnCls} onClick={handleCloseSession}>Encerrar sessão</button>
          </div>
        )}
        <button type="button" className={btnCls} onClick={() => setSessionsPanelOpen(!sessionsPanelOpen)} data-testid="button-toggle-sessions"><PanelLeft className="h-4 w-4 inline" /></button>
        <button type="button" className={btnCls} onClick={() => setRightRailOpen(!rightRailOpen)} aria-label="Alternar painel do cliente">Cliente/IA</button>
      </div>

      <div className={`flex-1 min-h-0 grid gap-2 p-2 overflow-y-auto lg:overflow-hidden ${sessionsPanelOpen && rightRailOpen ? "lg:grid-cols-[248px_minmax(0,1fr)_348px]" : sessionsPanelOpen ? "lg:grid-cols-[248px_minmax(0,1fr)]" : rightRailOpen ? "lg:grid-cols-[minmax(0,1fr)_348px]" : "lg:grid-cols-[minmax(0,1fr)]"}`}>
        {/* ===== Coluna 1: fila de sessões ===== */}
        {sessionsPanelOpen && (
          <section className="bg-[#111830] border border-[#26315C] rounded-[5px] flex flex-col min-h-[280px] lg:min-h-0 overflow-hidden">
            <h3 className="text-[11px] tracking-[0.16em] text-[#A9B6D8] font-bold px-3 pt-2.5 pb-2 flex justify-between items-center">FILA DE SESSÕES <span className={chipCls}><b className="text-white">{totalSessions}</b> abertas</span></h3>
            <div className="px-2.5 pb-2">
              <Input value={queueSearch} onChange={(e) => setQueueSearch(e.target.value)} placeholder="Buscar cliente, rota, #sessão…" className="h-8 bg-[#070B18] border-[#26315C] rounded-[5px] text-xs text-white" data-testid="input-queue-search" />
            </div>
            <div className="flex gap-1.5 px-2.5 pb-2 flex-wrap">
              {([["all", "Todas"], ["unassigned", "Sem dono"], ["ai", "Com IA"], ["sla", "SLA ⚠"]] as const).map(([id, label]) => (
                <button key={id} type="button" onClick={() => setQueueFilter(id)} className={`${btnCls} ${queueFilter === id ? "!border-[#FA5F52] text-white" : "text-[#A9B6D8]"}`}>{label}</button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-1.5 custom-scrollbar">
              {loadingList ? (
                <div className="flex flex-col items-center py-10 gap-2"><Loader2 className="h-6 w-6 animate-spin text-[#FA5F52]" /><span className="text-[10px] font-bold text-[#7E8DB8] uppercase tracking-widest">Sincronizando…</span></div>
              ) : queueItems.length === 0 ? (
                <p className="text-xs text-[#A9B6D8] text-center py-10">Nenhuma sessão na fila.<br />Quando um cliente pedir atendimento, aparece aqui.</p>
              ) : queueItems.map((s) => {
                const waitMin = Math.max(0, Math.floor((nowTick - new Date(s.createdAt).getTime()) / 60000));
                const isSel = selectedSessionId === s.id;
                const route = s.contextSnapshot?.origin && s.contextSnapshot?.destination ? `${s.contextSnapshot.origin} → ${s.contextSnapshot.destination}` : "rota não informada";
                return (
                  <button key={`${s.kind}-${s.id}`} type="button" onClick={() => (s.kind === "request" ? handleAcceptSession(s.id) : setSelectedSessionId(s.id))}
                    className={`w-full text-left p-2.5 rounded-[5px] border bg-[#171F3D] transition-colors ${isSel ? "border-[#FA5F52] shadow-[inset_3px_0_0_#FA5F52]" : "border-[#26315C] hover:border-[#FA5F52]"}`}>
                    <span className="flex justify-between items-center gap-2">
                      <b className="text-[13px] truncate">{s.kind === "request" ? t("admin.live_chat.new_service") : s.visitorId || "Visitante"}</b>
                      <span className={`text-xs font-bold ${waitMin >= 4 ? "text-red-400" : waitMin >= 2 ? "text-amber-400" : "text-emerald-400"}`}>{waitMin} min</span>
                    </span>
                    <span className="block text-xs text-[#A9B6D8] mt-0.5 truncate">{route} · #{String(s.id).slice(0, 8)}</span>
                    <span className="flex gap-1.5 mt-1.5 flex-wrap">
                      <span className={chipCls}>{s.kind === "request" ? "sem dono · clique p/ aceitar" : isSel && ownerMode === "ai" ? "● Dot Vendas (IA)" : "● Michel"}</span>
                      <span className={chipCls}>{s.serviceMode === "senior" ? "SÊNIOR" : "STANDARD"}</span>
                      {s.language && <span className={chipCls}>{s.language.toUpperCase()}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#7E8DB8] px-3 py-2 border-t border-[#26315C]">J/K navegar · Enter abrir · A assumir · H passar p/ IA · S compartilhar · 1–3 tiers · / respostas · Esc fechar</p>
          </section>
        )}

        {/* ===== Coluna 2: ofertas ===== */}
        <section className="bg-[#111830] border border-[#26315C] rounded-[5px] flex flex-col min-h-[420px] lg:min-h-0 overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 border-b border-[#26315C]">
            <span className="text-[17px] font-extrabold">{searchOrigin || sessionContext?.origin || "Origem"} <span className="text-[#FA5F52]">→</span> {searchDestination || sessionContext?.destination || "Destino"}</span>
            <span className={chipCls}>{getTripTypeLabel(tripType)}</span>
            <span className={chipCls}><b className="text-white">{adults + children + infants}</b> passageiro(s)</span>
            <span className={chipCls}>{searchCabinClass}</span>
            <span className={chipCls}>preços {searchedAt ? `de ${searchedAt}` : "—"} · reconferir antes de fechar</span>
            {sharedCount > 0 && <span className={chipCls}><b className="text-emerald-400">{sharedCount}</b> compartilhada(s) · {sharedCurrency} {sharedTotal.toFixed(2)}</span>}
            <div className="flex-1" />
            <button type="button" className={btnCls} onClick={() => setShowSearchForm(!showSearchForm)}>{showSearchForm ? "Ocultar busca" : "Editar pedido / nova busca"}</button>
          </div>

          {showSearchForm && (
            <div className="px-3 py-2.5 border-b border-[#26315C] bg-[#0D1430] space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {([["one_way", "Somente ida"], ["round_trip", "Ida e volta"], ["multi_city", "Multi-cidades"]] as const).map(([id, label]) => (
                  <button key={id} type="button" onClick={() => setTripType(id)} className={`${btnCls} ${tripType === id ? "!bg-[#FA5F52] !border-[#FA5F52] text-white" : "text-[#A9B6D8]"}`}>{label}</button>
                ))}
                <span className={chipCls}>modo: <b className="text-white">{effectiveServiceMode === "senior" ? "Sênior" : "Standard"}</b></span>
                {!selectedSession && (
                  <button type="button" className={btnCls} onClick={() => setWorkspaceModeOverride(workspaceModeOverride === "senior" ? "standard" : "senior")}>Alternar Standard/Sênior</button>
                )}
              </div>
              {tripType === "multi_city" ? (
                <div className="space-y-2">
                  {multiCityLegs.map((leg, idx) => (
                    <div key={idx} className="grid grid-cols-1 md:grid-cols-3 gap-2 relative">
                      <AdminLocationInput label={`${idx + 1}º trecho: origem`} value={leg.origin} onChange={(v) => updateMultiLeg(idx, "origin", v)} placeholder="Origem" testId={`multi-origin-${idx}`} />
                      <AdminLocationInput label="Destino" value={leg.destination} onChange={(v) => updateMultiLeg(idx, "destination", v)} placeholder="Destino" testId={`multi-dest-${idx}`} />
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Data</label>
                        <Input type="date" value={leg.date} onChange={(e) => updateMultiLeg(idx, "date", e.target.value)} className="bg-[#070B18] border-[#26315C] h-9 rounded-[5px] text-white" />
                      </div>
                      {multiCityLegs.length > 2 && (
                        <button type="button" aria-label="Remover trecho" className="absolute -right-1 -top-1 h-6 w-6 rounded-[5px] bg-red-500/20 text-red-400" onClick={() => removeMultiLeg(idx)}><Trash2 className="h-3 w-3 mx-auto" /></button>
                      )}
                    </div>
                  ))}
                  <button type="button" className={`${btnCls} w-full`} onClick={addMultiLeg} disabled={multiCityLegs.length >= 5}><Plus className="h-4 w-4 inline mr-1" />Adicionar trecho</button>
                </div>
              ) : (
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
                  <AdminLocationInput label={t("admin.live_chat.origin")} value={searchOrigin} onChange={setSearchOrigin} placeholder={t("admin.field_placeholder_airport")} testId="admin-search-origin" />
                  <AdminLocationInput label={t("admin.live_chat.destination")} value={searchDestination} onChange={setSearchDestination} placeholder={t("admin.field_placeholder_airport")} testId="admin-search-destination" />
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">{tripType === "round_trip" ? "Data ida" : t("admin.live_chat.departure_date")}</label>
                    <Input type="date" value={searchDate} onChange={(e) => setSearchDate(e.target.value)} className="bg-[#070B18] border-[#26315C] h-9 rounded-[5px] text-white" />
                  </div>
                  {tripType === "round_trip" && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Data volta</label>
                      <Input type="date" value={searchReturnDate} onChange={(e) => setSearchReturnDate(e.target.value)} className="bg-[#070B18] border-[#26315C] h-9 rounded-[5px] text-white" />
                    </div>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-end gap-3">
                {([["Adultos", adults, setAdults, 1], ["Crianças", children, setChildren, 0], ["Bebês", infants, setInfants, 0]] as const).map(([label, val, setter, min]) => (
                  <div key={label} className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-[#7E8DB8]">{label}</label>
                    <div className="flex items-center gap-1.5 bg-[#171F3D] p-0.5 rounded-[5px] border border-[#26315C]">
                      <button type="button" className="h-6 w-6 rounded-[5px] hover:bg-white/10" onClick={() => setter(Math.max(min, val - 1))}>−</button>
                      <span className="w-4 text-center text-xs font-bold">{val}</span>
                      <button type="button" className="h-6 w-6 rounded-[5px] hover:bg-white/10" onClick={() => setter(val + 1)}>+</button>
                    </div>
                  </div>
                ))}
                <div className="space-y-1 min-w-[140px]">
                  <label className="text-[10px] font-black uppercase tracking-widest text-[#7E8DB8]">Classe</label>
                  <Select value={searchCabinClass} onValueChange={setSearchCabinClass}>
                    <SelectTrigger className="bg-[#171F3D] border-[#26315C] h-8 rounded-[5px] text-xs font-bold text-white"><SelectValue /></SelectTrigger>
                    <SelectContent className="bg-[#111830] border-[#26315C] rounded-[5px] text-white">
                      <SelectItem value="economy">ECONÔMICA</SelectItem>
                      <SelectItem value="premium_economy">PREMIUM ECONOMY</SelectItem>
                      <SelectItem value="business">EXECUTIVA</SelectItem>
                      <SelectItem value="first">PRIMEIRA CLASSE</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <button type="button" className={`${btnCls} ${filterNonStop ? "!border-[#FA5F52] text-white" : "text-[#A9B6D8]"}`} onClick={() => setFilterNonStop(!filterNonStop)}>Apenas direto</button>
                <button type="button" className={`${coralBtnCls} flex-1 min-w-[140px] !py-2`} onClick={() => { setSearchError(null); void handleSearchFlights(); }}
                  disabled={searchingFlights || (tripType === "multi_city" ? !canSearchMultiCity : !canSearchStandard)}>
                  {searchingFlights ? <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> : <Search className="h-4 w-4 inline mr-2" />}Pesquisar agora
                </button>
              </div>
              {isSeniorLead && (
                <div className="grid md:grid-cols-2 gap-2 text-xs">
                  <div className="border border-amber-500/30 bg-amber-500/5 rounded-[5px] p-2.5">
                    <p className="font-bold text-amber-300 mb-1">Resumo sênior</p>
                    {sessionSummaryItems.map((i) => <p key={i.label} className="text-[#A9B6D8]">{i.label}: <b className="text-white">{i.value}</b></p>)}
                    {!selectedSession && <p className="text-[#A9B6D8] mt-1">Prioridade: {seniorPriorityLabels[seniorPreferences.priority]} · {seniorConnectionLabels[seniorPreferences.connections]} · {seniorBagLabels[seniorPreferences.bags]} · {seniorTimeLabels[seniorPreferences.time]}</p>}
                  </div>
                  <div className="border border-[#26315C] bg-[#111830] rounded-[5px] p-2.5">
                    <p className="font-bold text-white mb-1">Dicas do agente</p>
                    {seniorAgentTips.map((tip, i) => <p key={i} className="text-[#A9B6D8]">• {tip}</p>)}
                    {seniorQuickReplies.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {seniorQuickReplies.map((r, i) => <button key={i} type="button" className={btnCls} onClick={() => handleUseQuickReply(r)}>{r.slice(0, 42)}…</button>)}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 border-b border-[#26315C] bg-[#0D1430]">
            <span className="text-[11px] tracking-[0.12em] text-[#7E8DB8] font-bold">ORDENAR</span>
            <select value={sortMode} onChange={(e) => setSortMode(e.target.value as typeof sortMode)} className="bg-[#171F3D] text-white border border-[#26315C] rounded-[5px] px-2 py-1.5 text-xs" aria-label="Ordenar ofertas">
              <option value="value">Melhor custo-benefício</option>
              <option value="price">Menor preço</option>
              <option value="duration">Menor duração</option>
              <option value="arrival">Chegada mais cedo</option>
            </select>
            <span className="text-[11px] tracking-[0.12em] text-[#7E8DB8] font-bold">FILTROS</span>
            <button type="button" className={`${btnCls} ${filterMaxOneStop ? "!border-[#FA5F52]" : "text-[#A9B6D8]"}`} onClick={() => setFilterMaxOneStop(!filterMaxOneStop)}>≤ 1 parada</button>
            <button type="button" className={`${btnCls} ${filterBagIncluded ? "!border-[#FA5F52]" : "text-[#A9B6D8]"}`} onClick={() => setFilterBagIncluded(!filterBagIncluded)}>Mala incluída</button>
            <button type="button" className={`${btnCls} ${filterRefundable ? "!border-[#FA5F52]" : "text-[#A9B6D8]"}`} onClick={() => setFilterRefundable(!filterRefundable)}>Reembolsável</button>
            <select value={airlineFilter} onChange={(e) => setAirlineFilter(e.target.value)} className="bg-[#171F3D] text-white border border-[#26315C] rounded-[5px] px-2 py-1.5 text-xs" aria-label="Filtrar companhia">
              <option value="all">Todas as cias</option>
              {airlineOptions.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <span className={chipCls}><b className="text-white">{visibleFlights.length}</b> ofertas</span>
          </div>
          <div className="flex-1 overflow-y-auto custom-scrollbar min-h-0">
            {searchingFlights ? (
              <div className="p-3 space-y-2" aria-label="Buscando ofertas">
                {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-16 rounded-[5px] bg-[#171F3D] animate-pulse" />)}
                <p className="text-xs text-[#A9B6D8] text-center">Buscando ofertas na fonte… o chat continua utilizável.</p>
              </div>
            ) : searchError ? (
              <div className="m-3 border border-red-500/40 bg-red-500/10 rounded-[5px] p-4 text-center">
                <AlertTriangle className="h-6 w-6 text-red-400 mx-auto mb-2" />
                <p className="text-sm font-bold">A busca falhou na fonte de voos.</p>
                <p className="text-xs text-[#A9B6D8] mt-1">{searchError}</p>
                <button type="button" className={`${coralBtnCls} mt-3`} onClick={() => { setSearchError(null); void handleSearchFlights(); }}>Tentar de novo</button>
              </div>
            ) : visibleFlights.length === 0 ? (
              <div className="m-3 border border-dashed border-[#26315C] rounded-[5px] p-6 text-center">
                <Search className="h-8 w-8 text-[#7E8DB8] mx-auto mb-2" />
                <p className="text-sm font-bold">{flightResults.length ? "Nenhuma oferta com os filtros atuais." : t("admin.live_chat.no_flights_searched")}</p>
                <p className="text-xs text-[#A9B6D8] mt-1">{flightResults.length ? "Remova filtros ou amplie datas/aeroportos." : "Defina rota e datas acima e pesquise. Sem backend no preview, o estado vazio é honesto — nenhuma tarifa é inventada."}</p>
                {flightResults.length > 0 && <button type="button" className={`${btnCls} mt-3`} onClick={() => { setFilterNonStop(false); setFilterMaxOneStop(false); setFilterBagIncluded(false); setFilterRefundable(false); setAirlineFilter("all"); }}>Limpar filtros</button>}
              </div>
            ) : visibleFlights.map((flight, idx) => {
              const isShared = !!sharedBlockMap[flight.id];
              const recommendation = recommendationMap.get(flight.id);
              const currentPrice = getFlightPrice(flight);
              const expired = isExpired(flight);
              const bag = bagSummary(flight);
              const offset = dayOffset(flight);
              const expanded = expandedId === flight.id;
              const fee = agencyFeeTotal(flight);
              const base = flight.baseAmount ? Number(flight.baseAmount) : null;
              const tax = flight.taxAmount ? Number(flight.taxAmount) : null;
              const fareTax = base !== null ? base + (tax || 0) : currentPrice - fee;
              const margin = base !== null ? currentPrice - fareTax - fee : null;
              return (
                <div key={flight.id} className={`${idx === focusIdx ? "bg-[#18224A]" : ""} ${expanded ? "shadow-[inset_3px_0_0_#FA5F52]" : ""}`}>
                  <div className="grid grid-cols-[24px_minmax(0,1fr)_minmax(0,auto)] xl:grid-cols-[24px_minmax(0,140px)_minmax(0,1.2fr)_minmax(0,138px)_minmax(0,128px)_118px] gap-x-2.5 gap-y-1.5 items-center px-3 py-2 border-b border-[#1C2650] hover:bg-[#141D3E] cursor-pointer"
                    onClick={() => { setFocusIdx(idx); setExpandedId(expanded ? null : flight.id); }}>
                    <input type="checkbox" checked={compareIds.includes(flight.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggleCompare(flight.id)} className="accent-[#FA5F52] h-4 w-4" aria-label={`Comparar ${flight.airline} ${flight.flightNumber}`} />
                    <div className="min-w-0">
                      <p className="font-extrabold text-[13px] flex items-center gap-1.5 flex-wrap">
                        {flight.logoUrl ? <img src={flight.logoUrl} alt="" className="h-4 w-4 object-contain shrink-0" /> : null}
                        {flight.airline}
                        {flight.id === bestPriceId && <span className="text-[10px] font-extrabold px-1.5 py-px rounded-[5px] bg-[#0B3D2C] text-[#2FE6A8]">MELHOR PREÇO</span>}
                        {flight.id === fastestId && flight.id !== bestPriceId && <span className="text-[10px] font-extrabold px-1.5 py-px rounded-[5px] bg-[#3D2E0B] text-[#FFC24D]">MAIS RÁPIDO</span>}
                        {recommendation && <span className="text-[10px] font-extrabold px-1.5 py-px rounded-[5px] bg-amber-500 text-black">{getSeniorRecommendationLabel(recommendation.kind)}</span>}
                        {expired && <span className="text-[10px] font-extrabold px-1.5 py-px rounded-[5px] bg-red-500/20 text-red-300">EXPIRADA</span>}
                      </p>
                      <small className="block text-[#A9B6D8] font-semibold text-[11px] leading-snug break-words">{flight.flightNumber} · {flight.cabinClass || "econômica"} · tarifa {fareBrandOf(flight)}</small>
                    </div>
                    <div className="flex items-center gap-2 min-w-0 col-span-3 xl:col-span-1 order-4 xl:order-none">
                      <span className="shrink-0 whitespace-nowrap tabular-nums text-[17px] font-extrabold leading-none">{formatTime(flight.departureTime)}<small className="block text-[11px] text-[#A9B6D8] font-bold tracking-wider mt-0.5">{flight.originCode || searchOrigin}</small></span>
                      <span className="flex-1 min-w-0 text-center text-[11px] leading-snug text-[#A9B6D8] break-words">
                        {fmtDuration(durationMinutes(flight))} · <span className={flight.stops ? "text-[#FFC24D] font-extrabold" : "text-emerald-400 font-extrabold"}>{layoverLabel(flight)}</span>
                        <span className="block h-0.5 rounded bg-gradient-to-r from-[#3D4EAB] to-[#FA5F52] my-1 mx-1" />
                        {allianceOf(flight)}
                      </span>
                      <span className="shrink-0 whitespace-nowrap tabular-nums text-[17px] font-extrabold leading-none text-right">{formatTime(flight.arrivalTime)}<small className="block text-[11px] text-[#A9B6D8] font-bold tracking-wider mt-0.5">{flight.destinationCode || searchDestination}{offset > 0 && <b className="text-[#FFC24D]"> +{offset} dia</b>}</small></span>
                    </div>
                    <div className="hidden min-w-0 text-xs leading-snug text-[#A9B6D8] break-words xl:block">{bag.label.split(" · ").map((part, partIdx) => <span key={`${part}-${partIdx}`} className="block">{part}</span>)}<span className="block">assento: {flight.availableServices?.some((s) => /seat/i.test(s.type)) ? "pago (serviço)" : "confirmar"}</span></div>
                    <div className="min-w-0 text-right" onClick={(e) => e.stopPropagation()}>
                      {editingPrice === flight.id ? (
                        <span className="inline-flex items-center gap-1 bg-[#070B18] p-1 rounded-[5px] border border-[#FA5F52]">
                          <span className="text-[10px] font-bold text-[#7E8DB8]">$</span>
                          <Input autoFocus value={customPrices[flight.id] ?? flight.price}
                            onChange={(e) => setCustomPrices((prev) => ({ ...prev, [flight.id]: e.target.value }))}
                            onBlur={() => { setEditingPrice(null); handleUpdateSharedPrice(flight); }}
                            onKeyDown={(e) => e.key === "Enter" && setEditingPrice(null)}
                            className="h-7 w-20 border-0 bg-transparent text-xs font-black text-emerald-400 p-0 focus-visible:ring-0" />
                        </span>
                      ) : (
                        <button type="button" className="max-w-full text-right" onClick={() => setEditingPrice(flight.id)} title="Editar preço de venda">
                          <span className={`block whitespace-nowrap tabular-nums text-[19px] font-black leading-none ${expired ? "line-through text-red-300" : "text-[#2FE6A8]"}`}>{flight.currency} {currentPrice.toFixed(2)}</span>
                          <small className="block text-[11px] leading-snug text-[#7E8DB8] mt-0.5 break-words">cliente · taxa {isDomesticRoute(flight) ? "dom." : "intl."} US$ {fee.toFixed(0)} · editar</small>
                        </button>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-wrap col-span-3 xl:col-span-1 order-5 xl:order-none xl:flex-col gap-1.5 justify-end" onClick={(e) => e.stopPropagation()}>
                      <button type="button" className={isShared ? coralBtnCls : btnCls} disabled={!selectedSessionId || togglingFlight === flight.id || expired}
                        onClick={() => void shareFlightGuarded(flight)}>
                        {togglingFlight === flight.id ? <Loader2 className="h-3 w-3 animate-spin inline" /> : isShared ? "Compartilhado" : "Compartilhar"}
                      </button>
                      <button type="button" className={btnCls} onClick={() => setExpandedId(expanded ? null : flight.id)}>{expanded ? "Fechar" : "Detalhes"}</button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="border-b border-[#26315C] bg-[#0C1330] px-3 py-2.5 grid md:grid-cols-[1.35fr_1fr_1fr] gap-4">
                      <div>
                        <h4 className="text-[11px] tracking-[0.14em] text-[#FA5F52] font-bold mb-1.5">ITINERÁRIO COMPLETO</h4>
                        {flight.slices && flight.slices.length > 0 ? flight.slices.map((slice, sIdx) => (
                          <div key={sIdx}>
                            <p className="text-[10px] font-black text-[#A9B6D8] uppercase tracking-widest mt-1">{sIdx === 0 ? "Trecho ida" : sIdx === 1 ? "Trecho volta" : `Trecho ${sIdx + 1}`} · {slice.originCode} → {slice.destinationCode}</p>
                            {slice.segments.map((seg, segIdx) => (
                              <div key={segIdx}>
                                <div className="flex gap-2 py-1.5 border-b border-dashed border-[#22305F] text-xs">
                                  <span className="font-extrabold min-w-[104px]">{formatTime(seg.departureTime)} → {formatTime(seg.arrivalTime)}</span>
                                  <span className="text-[#A9B6D8]"><b className="text-white">{seg.originCode} → {seg.destinationCode}</b> · {seg.carrierName} {seg.flightNumber} · {seg.aircraftType || "aeronave indisponível"}<br />
                                  terminal {seg.originTerminal || "indisponível"} → {seg.destinationTerminal || "indisponível"} · gate indisponível · Wi-Fi/power indisponível na oferta</span>
                                </div>
                                {segIdx < slice.segments.length - 1 && (() => {
                                  const arr = new Date(seg.arrivalTime).getTime();
                                  const dep = new Date(slice.segments[segIdx + 1].departureTime).getTime();
                                  return <p className="text-xs text-[#FFC24D] py-1">espera {dep > arr ? fmtDuration(Math.round((dep - arr) / 60000)) : "confirmar"} em {seg.destinationCode}{seg.destinationCity ? ` (${seg.destinationCity})` : ""}</p>;
                                })()}
                              </div>
                            ))}
                          </div>
                        )) : <p className="text-xs text-[#A9B6D8]">Segmentos indisponíveis nesta oferta — {flight.airline} {flight.flightNumber}, {flight.originCode || searchOrigin} → {flight.destinationCode || searchDestination}, {layoverLabel(flight)}.</p>}
                        {recommendation && <p className="text-xs text-amber-200/90 italic mt-2">“{recommendation.reasonLine}”</p>}
                      </div>
                      <div>
                        <h4 className="text-[11px] tracking-[0.14em] text-[#FA5F52] font-bold mb-1.5">REGRAS E BAGAGEM</h4>
                        {kvRow("Bagagem", bag.label)}
                        {kvRow("Mala extra", (() => { const s = flight.availableServices?.find((x) => /bag/i.test(x.type)); return s ? `${s.totalCurrency} ${Number(s.totalAmount).toFixed(2)} (serviço)` : "confirmar por trecho"; })())}
                        {kvRow("Assento", flight.availableServices?.some((s) => /seat/i.test(s.type)) ? "pago (serviço disponível)" : "confirmar")}
                        {kvRow("Reembolso", conditionLabel(flight.conditions?.refundBeforeDeparture))}
                        {kvRow("Alteração", conditionLabel(flight.conditions?.changeBeforeDeparture))}
                        {kvRow("Hold / segurar", flight.expiresAt ? `oferta válida até ${formatDate(flight.expiresAt)}` : "se a cia permitir — confirmar")}
                        {kvRow("Emissões", flight.totalEmissionsKg ? `${Number(flight.totalEmissionsKg).toFixed(0)} kg CO₂e` : "indisponível")}
                        {kvRow("Documentos", flight.passengerIdentityDocumentsRequired ? "documento de identidade exigido" : "confirmar")}
                        <div className="flex gap-1.5 mt-2 flex-wrap">
                          <button type="button" className={btnCls} onClick={() => { logActivity(`Hold solicitado p/ ${flight.airline} ${flight.flightNumber} — aguardando confirmação da cia (nada reservado ainda)`); setLiveMessage(`Posso tentar segurar essa tarifa (${flight.airline} ${flight.currency} ${currentPrice.toFixed(2)}) enquanto você decide? A confirmação depende da companhia.`); }}>Solicitar hold</button>
                          {expired && <button type="button" className={coralBtnCls} onClick={() => { setSearchError(null); void handleSearchFlights(); }}>Reconferir preço</button>}
                        </div>
                      </div>
                      <div>
                        <h4 className="text-[11px] tracking-[0.14em] text-[#FA5F52] font-bold mb-1.5">PREÇO — VISÃO DO VENDEDOR</h4>
                        {kvRow("Tarifa + taxas", `${flight.currency} ${fareTax.toFixed(2)}${base === null ? " (estimado: total − taxa)" : ""}`)}
                        {base !== null && kvRow("Base / taxas", `${flight.currency} ${base.toFixed(2)} / ${flight.currency} ${(tax || 0).toFixed(2)}`)}
                        {kvRow(`Taxa agência (${isDomesticRoute(flight) ? "doméstica US$ 40" : "internacional US$ 75"})`, `US$ ${fee.toFixed(2)}`)}
                        {kvRow("Margem", margin === null ? "— (sem base da fonte)" : `${flight.currency} ${margin.toFixed(2)}`)}
                        <div className="flex items-center justify-between border-t border-[#26315C] mt-1 pt-1.5 text-[13px]"><span>Total cliente</span><b className="text-[#2FE6A8] text-[15px]">{flight.currency} {currentPrice.toFixed(2)}</b></div>
                        {kvRow("Validade do preço", expired ? "EXPIRADO — reconferir" : flight.expiresAt ? `até ${formatDate(flight.expiresAt)}` : "reconfirmar antes de fechar")}
                        {kvRow("Fonte", searchedAt ? `busca de ${searchedAt}` : "indisponível")}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {compareOpen && compareIds.length > 0 && (
              <div className="border-t border-[#26315C] bg-[#0C1330] p-3 overflow-x-auto">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-[11px] tracking-[0.14em] text-[#FA5F52] font-bold">COMPARAR LADO A LADO</h4>
                  <button type="button" className={btnCls} onClick={() => setCompareOpen(false)}>Fechar (Esc)</button>
                </div>
                <table className="w-full text-xs min-w-[560px]">
                  <thead><tr className="text-left text-[#A9B6D8]"><th className="py-1 pr-2">Campo</th>{compareIds.map((id) => { const f = flightResults.find((x) => x.id === id); return f ? <th key={id} className="py-1 pr-2 text-white">{f.airline} {f.flightNumber}</th> : null; })}</tr></thead>
                  <tbody className="text-[#A9B6D8]">
                    {([
                      ["Horário", (f: FlightResult) => `${formatTime(f.departureTime)} ${f.originCode || ""} → ${formatTime(f.arrivalTime)} ${f.destinationCode || ""}${dayOffset(f) > 0 ? ` +${dayOffset(f)}d` : ""}`],
                      ["Duração / paradas", (f: FlightResult) => `${fmtDuration(durationMinutes(f))} · ${layoverLabel(f)}`],
                      ["Tarifa / cabine", (f: FlightResult) => `${fareBrandOf(f)} · ${f.cabinClass || "confirmar"}`],
                      ["Bagagem", (f: FlightResult) => bagSummary(f).label],
                      ["Reembolso", (f: FlightResult) => conditionLabel(f.conditions?.refundBeforeDeparture)],
                      ["Alteração", (f: FlightResult) => conditionLabel(f.conditions?.changeBeforeDeparture)],
                      ["Aliança", (f: FlightResult) => allianceOf(f)],
                      ["Total cliente", (f: FlightResult) => `${f.currency} ${getFlightPrice(f).toFixed(2)}`],
                    ] as [string, (f: FlightResult) => string][]).map(([label, fn]) => (
                      <tr key={label} className="border-t border-[#1C2650]"><td className="py-1.5 pr-2 font-bold text-white">{label}</td>{compareIds.map((id) => { const f = flightResults.find((x) => x.id === id); return <td key={id} className="py-1.5 pr-2">{f ? fn(f) : "—"}</td>; })}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-[#26315C] bg-[#0D1430]">
            <span className={chipCls}><b className="text-white">{compareIds.length}</b> selecionada(s) p/ comparar</span>
            <button type="button" className={btnCls} disabled={compareIds.length < 2} onClick={() => setCompareOpen(!compareOpen)}>Comparar lado a lado</button>
            <button type="button" className={coralBtnCls} disabled={!selectedSessionId || !tierFlights.length} onClick={() => void handleSendTiers()}>Enviar 3 opções (Econômica · Custo-benefício · Conforto)</button>
            <button type="button" className={btnCls} disabled={!selectedSessionId || sharedCount === 0 || sendingPricingSummary} onClick={() => { void handleSendPricingSummary(); logActivity("Resumo de preços compartilhado enviado"); }}>
              {sendingPricingSummary ? <Loader2 className="h-3 w-3 animate-spin inline" /> : <Receipt className="h-3.5 w-3.5 inline mr-1" />}Resumo de preços
            </button>
            <div className="flex-1" />
            <span className="text-[11px] text-[#7E8DB8]">C comparar · S compartilhar · 1–3 tiers</span>
          </div>
        </section>
        {/* ===== Coluna 3: cliente + copiloto IA + conversa ===== */}
        {rightRailOpen && (
          <aside className="bg-[#111830] border border-[#26315C] rounded-[5px] flex flex-col min-h-[420px] lg:min-h-0 overflow-hidden">
            <div className="flex-1 overflow-y-auto custom-scrollbar min-h-0">
              <div className="border-b border-[#26315C] px-3 py-2.5">
                <h4 className="text-[11px] tracking-[0.16em] text-[#A9B6D8] font-bold mb-1.5 flex justify-between">CLIENTE <span className="text-[#7E8DB8] normal-case tracking-normal">{selectedSessionId ? `#${String(selectedSessionId).slice(0, 8)}` : "sem sessão"}</span></h4>
                {kvRow("Nome / contato", selectedSession?.visitorId || "não informado ainda")}
                {kvRow("Pedido", sessionContext?.origin && sessionContext?.destination ? `${sessionContext.origin} → ${sessionContext.destination}` : searchOrigin && searchDestination ? `${searchOrigin} → ${searchDestination}` : "não informado ainda")}
                {kvRow("Datas", sessionContext?.date ? `${sessionContext.date}${sessionContext.returnDate ? ` → ${sessionContext.returnDate}` : ""}` : searchDate || "não informado ainda")}
                {kvRow("Passageiros", sessionContext?.passengers || String(adults + children + infants))}
                {kvRow("Orçamento", "não informado ainda")}
                {kvRow("Histórico", "indisponível nesta tela")}
                {kvRow("Idioma", (selectedSession?.language || "pt").toUpperCase())}
                {kvRow("Dono do atendimento", ownerMode === "ai" ? "Dot Vendas (IA)" : "Michel (humano)")}
                <div className="flex gap-1.5 mt-2 flex-wrap">
                  <a className={`${btnCls} inline-block`} href="https://wa.me/18623501161" target="_blank" rel="noreferrer">WhatsApp da agência</a>
                  <button type="button" className={btnCls} disabled={!selectedSessionId} onClick={() => { logActivity("Pagamento: link NÃO gerado automaticamente — fechamento e cobrança são do Michel"); setLiveMessage("Para fechar, eu te envio o link de pagamento seguro da agência. O preço final eu reconfirmo antes, sem surpresa."); }}>Preparar pagamento</button>
                </div>
                <p className="text-[11px] text-[#7E8DB8] mt-2">Regra dura: a IA nunca fecha venda, reserva ou cobra — fechamento é do Michel.</p>
              </div>

              <div className="border-b border-[#26315C] px-3 py-2.5">
                <h4 className="text-[11px] tracking-[0.16em] text-[#A9B6D8] font-bold mb-2 flex justify-between">COPILOTO IA <span className={chipCls}><span className="h-2 w-2 rounded-full bg-[#4DC9FF]" /> Dot Vendas</span></h4>
                <div className="bg-gradient-to-b from-[#0E2A3F] to-[#0C1E33] border border-[#1E4A66] rounded-[5px] p-2.5">
                  <p className="font-bold text-[13px] mb-1">▶ Próxima melhor ação: {copilot.next}</p>
                  <p className="text-xs text-[#A9B6D8]">Objeção provável: {copilot.objection}</p>
                  {copilot.draft && <div className="bg-[#070B18] border border-[#26315C] rounded-[5px] p-2 text-xs text-[#A9B6D8] my-2 whitespace-pre-wrap">{copilot.draft}</div>}
                  <div className="flex gap-1.5 flex-wrap">
                    <button type="button" className={coralBtnCls} disabled={!copilot.draft} onClick={() => { setLiveMessage(copilot.draft); chatInputRef.current?.focus(); }}>Usar rascunho</button>
                    <button type="button" className={btnCls} disabled={!copilot.draft} onClick={() => { setLiveMessage(copilot.draft); chatInputRef.current?.focus(); }}>Editar</button>
                    {ownerMode === "human" ? (
                      <button type="button" className={btnCls} onClick={() => handoffTo("ai")}>IA assume a conversa</button>
                    ) : (
                      <button type="button" className={btnCls} onClick={() => handoffTo("human")}>Michel assume agora</button>
                    )}
                  </div>
                </div>
              </div>

              <div className="border-b border-[#26315C] px-3 py-2.5">
                <h4 className="text-[11px] tracking-[0.16em] text-[#A9B6D8] font-bold mb-2 flex justify-between">CONVERSA <span className={chipCls}>sem sair das vendas{unreadCount ? ` · ${unreadCount} msg` : ""}</span></h4>
                {!selectedSessionId ? (
                  <p className="text-xs text-[#A9B6D8]">Selecione uma sessão na fila para ver e responder a conversa aqui.</p>
                ) : (sessionDetail?.messages?.length || 0) === 0 ? (
                  <p className="text-xs text-[#A9B6D8]">Nenhuma mensagem ainda nesta sessão.</p>
                ) : sessionDetail?.messages?.map((msg) => {
                  const isClient = msg.role === "client" || msg.role === "user" || msg.role === "visitor";
                  const isAi = /ai|bot|assistant|dot|mia/i.test(msg.role);
                  return (
                    <div key={msg.id} className={`max-w-[88%] px-2.5 py-2 rounded-[5px] mb-1.5 text-[12.5px] leading-snug ${isClient ? "bg-[#171F3D] border border-[#26315C]" : "bg-[#2A1B3D] border border-[#4A2E6B] ml-auto"}`}>
                      {msg.content}
                      <small className="block text-[#7E8DB8] text-[10px] mt-1">{isClient ? "cliente" : isAi ? "Dot Vendas (IA)" : "Michel"} · {formatTime(msg.createdAt)}</small>
                    </div>
                  );
                })}
                <div ref={liveMsgEndRef} />
                {seniorQuickReplies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {seniorQuickReplies.map((r, i) => <button key={i} type="button" className={btnCls} onClick={() => handleUseQuickReply(r)}>{r.slice(0, 38)}…</button>)}
                  </div>
                )}
              </div>

              <div className="border-b border-[#26315C] px-3 py-2.5">
                <h4 className="text-[11px] tracking-[0.16em] text-[#A9B6D8] font-bold mb-2">NOTA / BLOCO P/ CLIENTE</h4>
                <div className="flex gap-1.5">
                  <div className="flex-1 relative">
                    <StickyNote className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7E8DB8]" />
                    <Input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={t("admin.live_chat.add_note_placeholder")}
                      className="bg-[#070B18] border-[#26315C] pl-9 h-9 rounded-[5px] text-xs text-white" />
                  </div>
                  <button type="button" className={coralBtnCls} onClick={() => { void handleSendNote(); logActivity("Nota/bloco enviado ao cliente"); }} disabled={!noteText.trim() || sendingNote || !selectedSessionId}>
                    {sendingNote ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="px-3 py-2.5">
                <h4 className="text-[11px] tracking-[0.16em] text-[#A9B6D8] font-bold mb-1.5">ATIVIDADE</h4>
                {activityLog.length === 0 ? (
                  <p className="text-xs text-[#A9B6D8]">Buscas, compartilhamentos e passagens de bastão aparecem aqui com horário.</p>
                ) : activityLog.map((entry, i) => (
                  <div key={i} className="text-xs text-[#A9B6D8] py-1 border-b border-dashed border-[#1C2650]"><b className="text-white">{entry.at}</b> {entry.text}</div>
                ))}
              </div>
            </div>

            <div className="flex gap-1.5 p-2 border-t border-[#26315C]">
              <Input ref={chatInputRef} value={liveMessage} onChange={(e) => setLiveMessage(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void handleSendLiveMessage(); } }}
                placeholder={ownerMode === "ai" ? "Responder como Dot Vendas (IA)…  ( / = respostas rápidas )" : "Responder como Michel…  ( / = respostas rápidas )"}
                className="flex-1 bg-[#070B18] border-[#26315C] rounded-[5px] text-white h-9 text-[13px]" disabled={!selectedSessionId} />
              <button type="button" className={`${coralBtnCls} !px-3.5`} disabled={!selectedSessionId || !liveMessage.trim() || sendingMessage}
                onClick={() => { void handleSendLiveMessage(); logActivity(ownerMode === "ai" ? "Mensagem enviada como Dot Vendas (IA)" : "Mensagem enviada como Michel"); }}>
                {sendingMessage ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar"}
              </button>
            </div>
          </aside>
        )}
      </div>

      <Dialog open={videoModalOpen} onOpenChange={setVideoModalOpen}>
        <DialogContent className="max-w-4xl h-[80vh] bg-slate-950 border-white/10 p-0 overflow-hidden">
          <DialogHeader className="p-4 border-b border-white/10 bg-black/40">
            <DialogTitle className="text-white font-display uppercase tracking-widest flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {t("admin.live_chat.secure_consultation_room")}
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 w-full h-full min-h-0 bg-black">
            <iframe
              src={`https://meet.jit.si/MichelsTravel_Session_${selectedSessionId || 'General'}`}
              allow="camera; microphone; fullscreen; display-capture; autoplay"
              className="w-full h-full border-0"
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}


export default function AdminLiveChat() {
  const [, setLocation] = useLocation();
  const [activeTab, setActiveTab] = useState<"chat" | "vendas">("chat");
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const autoScrollEnabledRef = useRef(true);
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const qc = useQueryClient();

  const { t } = useI18n();
  const { data: adminCheck, isLoading: adminCheckLoading } = useQuery<{ isAdmin: boolean }>({
    queryKey: ["/api/admin/check"],
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const requestedSession = new URLSearchParams(window.location.search).get("session");
    if (requestedSession) {
      setActiveTab("vendas");
    }
  }, []);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginPassword.trim()) return;
    setLoginLoading(true);
    setLoginError("");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: loginPassword }),
        credentials: "include",
      });
      if (res.ok) {
        localStorage.setItem("mt-admin", "1");
        qc.invalidateQueries({ queryKey: ["/api/admin/check"] });
      } else if (res.status === 429) {
        setLoginError("Muitas tentativas. Aguarde 15 minutos.");
      } else {
        setLoginError("Senha incorreta");
      }
    } catch {
      setLoginError("Erro de conexão");
    } finally {
      setLoginLoading(false);
    }
  };

  const { data: conversations = [], isLoading } = useQuery<Conversation[]>({
    queryKey: ["/api/admin/chatbot/conversations"],
    refetchInterval: 5000,
    enabled: !!adminCheck?.isAdmin,
  });

  const { data: selectedMessages = [] } = useQuery<Message[]>({
    queryKey: ["/api/admin/chatbot/conversations", selectedConvId, "messages"],
    enabled: !!selectedConvId && !!adminCheck?.isAdmin,
    refetchInterval: 3000,
    queryFn: async () => {
      const res = await fetch(`/api/admin/chatbot/conversations/${selectedConvId}/messages`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch messages");
      return res.json();
    },
  });

  const sendReply = useMutation({
    mutationFn: async (content: string) => {
      await apiRequest("POST", "/api/admin/chatbot/reply", {
        conversationId: selectedConvId,
        content,
      });
    },
    onSuccess: () => {
      setReply("");
      qc.invalidateQueries({ queryKey: ["/api/admin/chatbot/conversations", selectedConvId, "messages"] });
      qc.invalidateQueries({ queryKey: ["/api/admin/chatbot/conversations"] });
    },
  });

  const resolveConv = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("POST", `/api/admin/chatbot/escalations/${id}/resolve`, {});
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/admin/chatbot/conversations"] });
    },
  });

  const scrollToBottom = useCallback(() => {
    if (autoScrollEnabledRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [selectedMessages, scrollToBottom]);

  const selectedConv = conversations.find((c) => c.id === selectedConvId);
  const escalatedConvs = conversations.filter((c) => c.escalated && !c.resolved);

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch {
      return dateStr;
    }
  };

  if (adminCheckLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!adminCheck?.isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
        <Card className="w-full max-w-sm glass p-6 border-white/10">
          <div className="flex flex-col items-center mb-6">
            <div className="h-16 w-16 rounded-2xl bg-primary/20 flex items-center justify-center mb-3 border border-primary/30">
              <Headphones className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-xl font-bold text-white font-display uppercase tracking-widest">{t("admin.live_chat.title")}</h1>
            <p className="text-xs text-slate-400 font-medium">{t("admin.security_auth")}</p>
          </div>
          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <Input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder={t("admin.login_password_placeholder")}
                className="pl-10 glass bg-white/5 border-white/10 text-white"
                autoFocus
                disabled={loginLoading}
              />
            </div>
            {loginError && (
              <p className="text-sm text-coral-500 text-center font-bold tracking-tight">{loginError}</p>
            )}
            <Button type="submit" className="w-full h-11 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl" disabled={!loginPassword.trim() || loginLoading}>
              {loginLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {t("admin.login_button")}
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-slate-950 text-white overflow-hidden p-4 gap-4">
      <div className="glass border-white/10 rounded-3xl p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setLocation("/admin")}
            className="hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-lg font-bold font-display uppercase tracking-widest leading-none mb-1">{t("admin.live_chat.title")}</h1>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter">
              {t("admin.live_chat.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-black/40 p-1.5 rounded-2xl border border-white/10">
          <button
            onClick={() => { setActiveTab("chat"); setSelectedConvId(null); }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all uppercase tracking-widest flex items-center gap-2 ${
              activeTab === "chat"
                ? "bg-primary text-white shadow-lg shadow-primary/20"
                : "text-slate-500 hover:text-white hover:bg-white/5"
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Chat
          </button>
          <button
            onClick={() => { setActiveTab("vendas"); setSelectedConvId(null); }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all uppercase tracking-widest flex items-center gap-2 ${
              activeTab === "vendas"
                ? "bg-primary text-white shadow-lg shadow-primary/20"
                : "text-slate-500 hover:text-white hover:bg-white/5"
            }`}
          >
            <Plane className="h-3.5 w-3.5" />
            Vendas
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        {activeTab === "vendas" ? (
          <LiveSalesPanel />
        ) : (
          <div className="h-full flex gap-4">
            <div className={`glass border-white/10 rounded-3xl overflow-hidden flex flex-col ${selectedConvId ? "w-80" : "flex-1"}`}>
              <div className="p-4 border-b border-white/10 bg-white/5 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Conversas Ativas</span>
                {escalatedConvs.length > 0 && (
                  <Badge className="bg-coral-500 text-white border-0 font-black animate-pulse">
                    {escalatedConvs.length} ALERTA(S)
                  </Badge>
                )}
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-2 custom-scrollbar">
                {isLoading ? (
                   <div className="py-20 flex flex-col items-center justify-center opacity-30">
                     <Loader2 className="h-8 w-8 animate-spin" />
                   </div>
                ) : conversations.length === 0 ? (
                  <div className="py-20 flex flex-col items-center justify-center opacity-30">
                    <MessageSquare className="h-10 w-10 mb-4" />
                    <p className="text-xs font-bold uppercase tracking-widest">Nenhuma conversa encontrada</p>
                  </div>
                ) : (
                  conversations.map((conv) => (
                    <button
                      key={conv.id}
                      onClick={() => setSelectedConvId(conv.id)}
                      className={`w-full text-left p-4 rounded-2xl transition-all border ${
                        selectedConvId === conv.id
                          ? "bg-primary/20 border-primary/40"
                          : "hover:bg-white/5 border-transparent"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-xs font-bold text-white truncate">#{conv.id} - {conv.visitorId || "Visitante"}</span>
                        {conv.escalated && !conv.resolved && (
                          <div className="h-1.5 w-1.5 rounded-full bg-coral-500 shadow-[0_0_8px_rgba(255,107,107,0.8)]" />
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 font-medium truncate mb-1">
                        {conv.messages[conv.messages.length - 1]?.content || "Iniciando..."}
                      </p>
                      <div className="text-[9px] font-bold text-slate-600 uppercase tracking-tighter">
                        {formatDate(conv.createdAt)}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {selectedConvId && (
              <div className="flex-1 glass border-white/10 rounded-3xl flex flex-col overflow-hidden">
                <div className="p-4 border-b border-white/10 bg-white/5 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white tracking-tight">#{selectedConvId} - Chat em Tempo Real</h3>
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Seguro e Criptografado</p>
                  </div>
                  {selectedConv?.escalated && !selectedConv?.resolved && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => resolveConv.mutate(selectedConvId)}
                      disabled={resolveConv.isPending}
                      className="rounded-xl border-emerald-500/50 text-emerald-400 hover:bg-emerald-500/10 h-8"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-2" />
                      Marcar Resolvido
                    </Button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar" ref={messagesContainerRef}>
                  {selectedMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.role === "user" ? "justify-start" : "justify-end"}`}
                    >
                      <div className={`max-w-[70%] p-4 rounded-2xl text-xs leading-relaxed ${
                        msg.role === "user"
                          ? "glass bg-white/5 text-slate-200 rounded-bl-sm border-white/10"
                          : "bg-primary text-white rounded-br-sm shadow-xl shadow-primary/10"
                      }`}>
                        {msg.content}
                        <div className={`text-[9px] mt-2 font-bold opacity-40 uppercase tracking-tighter`}>
                          {formatDate(msg.createdAt)}
                        </div>
                      </div>
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>

                <div className="p-4 border-t border-white/10 bg-white/5">
                  <div className="flex items-center gap-3">
                    <Input
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          sendReply.mutate(reply.trim());
                        }
                      }}
                      placeholder={t("admin.live_chat.reply_placeholder")}
                      className="glass bg-white/5 border-white/10 h-11 rounded-2xl text-white px-4"
                      disabled={sendReply.isPending}
                    />
                    <Button
                      size="icon"
                      onClick={() => sendReply.mutate(reply.trim())}
                      disabled={!reply.trim() || sendReply.isPending}
                      className="h-11 w-11 rounded-2xl bg-primary shadow-lg shadow-primary/20"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

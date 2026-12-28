import { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNowStrict } from "date-fns";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Send,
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
  LogOut,
  Lock,
  Headphones,
  Video,
  Phone,
  Loader2,
  Settings,
  BarChart3,
  Search,
  Plane,
  Eye,
  EyeOff,
  X,
  Users,
  Calendar,
  ArrowRight,
  MapPin,
  Pencil,
  StickyNote,
  DollarSign,
  Receipt,
  Share2,
  Mail,
  ArrowLeft,
  FileText,
  BellRing,
  Flame,
  Wallet,
  Smartphone,
} from "lucide-react";
import { useDebounce } from "@/hooks/use-debounce";
import { getOwnerPushSubscription, subscribeOwnerPush } from "@/lib/ownerPush";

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
}: {
  value: string;
  onChange: (iata: string) => void;
  placeholder: string;
  testId: string;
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
    <div className="relative" ref={wrapperRef}>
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
          className="pl-7 text-sm h-9"
          data-testid={testId}
        />
        {loading && <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-muted-foreground" />}
      </div>
      {open && results.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-background border border-border rounded-md shadow-lg z-50 max-h-48 overflow-y-auto">
          {results.map((place) => (
            <button
              type="button"
              key={place.id}
              onClick={() => handleSelect(place)}
              data-testid={`place-option-${place.iataCode}`}
              className="w-full text-left px-3 py-2 hover-elevate flex items-center gap-2 text-sm"
            >
              <div className="flex-shrink-0">
                {place.type === "airport" ? (
                  <Plane className="h-3.5 w-3.5 text-[#0074DE]" />
                ) : (
                  <MapPin className="h-3.5 w-3.5 text-[#0074DE]" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <span className="font-medium text-foreground">{place.name}</span>
                <span className="text-[#0074DE] font-bold ml-1">({place.iataCode})</span>
                <span className="text-xs text-muted-foreground ml-1">
                  {place.cityName ? `${place.cityName}, ` : ""}{place.countryName}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const STORAGE_KEY = "michels-admin-token";

function getToken(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

function setToken(token: string) {
  localStorage.setItem(STORAGE_KEY, token);
}

function clearToken() {
  localStorage.removeItem(STORAGE_KEY);
}

function authFetch(url: string, options: RequestInit = {}) {
  const token = getToken();
  return fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
    },
  });
}

type AdminAppTab = "chat" | "vendas" | "mensagens" | "alertas";

function readAdminAppTarget() {
  if (typeof window === "undefined") {
    return {
      tab: "alertas" as AdminAppTab,
      sessionId: null as number | null,
      threadId: null as number | null,
    };
  }

  const params = new URLSearchParams(window.location.search);
  const tabParam = params.get("tab");
  const sessionId = Number(params.get("session") || "");
  const threadId = Number(params.get("thread") || "");

  const tab: AdminAppTab =
    tabParam === "chat" || tabParam === "vendas" || tabParam === "mensagens" || tabParam === "alertas"
      ? tabParam
      : "alertas";

  return {
    tab,
    sessionId: Number.isFinite(sessionId) && sessionId > 0 ? sessionId : null,
    threadId: Number.isFinite(threadId) && threadId > 0 ? threadId : null,
  };
}

function formatRelativeMoment(value?: string | null) {
  if (!value) return "Agora";
  try {
    return formatDistanceToNowStrict(new Date(value), { addSuffix: true });
  } catch {
    return "Agora";
  }
}

interface Message {
  id: number;
  conversationId: number;
  role: string;
  content: string;
  createdAt: string;
}

interface Conversation {
  id: number;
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
  id: number;
  conversationId: number | null;
  visitorId: string | null;
  language: string | null;
  status: string;
  createdAt: string;
}

interface LiveSessionActive {
  id: number;
  conversationId: number | null;
  visitorId: string | null;
  language: string | null;
  status: string;
  createdAt: string;
}

interface LiveMessage {
  id: number;
  sessionId: number;
  role: string;
  content: string;
  createdAt: string;
}

interface LiveSessionDetail {
  id: number;
  status: string;
  visitorId: string | null;
  messages: LiveMessage[];
  blocks: LiveBlock[];
  bookingStatus: string | null;
  approvedFlightData: any;
  approvedOfferId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  submittedDocuments: any;
  bookingId: number | null;
}

interface LiveBlock {
  id: number;
  sessionId: number;
  blockType: string;
  payload: unknown;
  shared: boolean;
  sortOrder: number;
}

interface OwnerDeskMobileAlert {
  id: string;
  level: "critical" | "attention" | "info";
  title: string;
  summary: string;
  customerCaseId: string;
  customerName: string | null;
  route: string | null;
  stageLabel: string;
  heatScore: number;
  triggeredAt: string | null;
  action: "open-live-desk" | "open-bookings" | "focus-inbox" | "call" | "whatsapp" | "email";
  actionLabel: string;
  actionUrl: string;
  customerPhone: string | null;
  customerEmail: string | null;
  liveSessionId: number | null;
  bookingId: number | null;
  threadId: number | null;
}

interface OwnerDeskMobileFollowUp {
  id: string;
  customerCaseId: string;
  customerName: string | null;
  route: string | null;
  dueAt: string;
  overdue: boolean;
  urgency: "overdue" | "soon" | "planned";
  reason: string;
  channel: "open-live-desk" | "open-bookings" | "focus-inbox" | "call" | "whatsapp" | "email";
  actionLabel: string;
  actionUrl: string;
  customerPhone: string | null;
  customerEmail: string | null;
  liveSessionId: number | null;
  bookingId: number | null;
  threadId: number | null;
}

interface OwnerDeskMobileData {
  generatedAt: string;
  summary: {
    totalCases: number;
    hotCases: number;
    seniorCases: number;
    paymentWatch: number;
    liveNow: number;
    alertingNow: number;
    overdueFollowUps: number;
  };
  mobileDeck: {
    headline: string;
    criticalCount: number;
    dueSoonCount: number;
  };
  alerts: OwnerDeskMobileAlert[];
  followUps: OwnerDeskMobileFollowUp[];
}

interface FlightResult {
  id: string;
  airline: string;
  flightNumber: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  price: number;
  currency: string;
  stops: number;
  logoUrl?: string | null;
  originCity?: string | null;
  destinationCity?: string | null;
  originCode?: string | null;
  destinationCode?: string | null;
  cabinClass?: string | null;
}

function LoginScreen({ onLogin }: { onLogin: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/admin-app/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (res.ok && data.token) {
        setToken(data.token);
        onLogin();
      } else if (res.status === 429) {
        setError("Muitas tentativas. Aguarde 15 minutos.");
      } else {
        setError("Senha incorreta");
      }
    } catch {
      setError("Erro de conexão");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0074DE] p-4">
      <Card className="w-full max-w-sm p-6">
        <div className="flex flex-col items-center mb-6">
          <div className="h-16 w-16 rounded-2xl bg-[#0074DE] flex items-center justify-center mb-3">
            <Headphones className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-xl font-bold text-foreground">Michels Travel</h1>
          <p className="text-sm text-muted-foreground">Painel de Atendimento</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Senha de administrador"
              className="pl-10"
              autoFocus
              disabled={loading}
              data-testid="input-admin-password"
            />
          </div>
          {error && (
            <p className="text-sm text-destructive text-center" data-testid="text-login-error">{error}</p>
          )}
          <Button type="submit" className="w-full" disabled={!password.trim() || loading} data-testid="button-admin-login">
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Entrar
          </Button>
        </form>
      </Card>
    </div>
  );
}

function LiveSalesPanel({
  onLogout,
  initialSessionId = null,
}: {
  onLogout: () => void;
  initialSessionId?: number | null;
}) {
  const [requests, setRequests] = useState<LiveSessionRequest[]>([]);
  const [activeSessions, setActiveSessions] = useState<LiveSessionActive[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(initialSessionId);
  const [sessionDetail, setSessionDetail] = useState<LiveSessionDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);

  const [searchOrigin, setSearchOrigin] = useState("");
  const [searchDestination, setSearchDestination] = useState("");
  const [searchDate, setSearchDate] = useState("");
  const [searchReturnDate, setSearchReturnDate] = useState("");
  const [searchPassengers, setSearchPassengers] = useState("1");
  const [searchCabinClass, setSearchCabinClass] = useState("economy");
  const [tripType, setTripType] = useState<"round_trip" | "one_way">("round_trip");
  const [searchingFlights, setSearchingFlights] = useState(false);
  const [flightResults, setFlightResults] = useState<FlightResult[]>([]);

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
  const liveMsgEndRef = useRef<HTMLDivElement>(null);

  const [bookingDrawerOpen, setBookingDrawerOpen] = useState(false);
  const [approvingFlight, setApprovingFlight] = useState(false);
  const [requestingDocs, setRequestingDocs] = useState(false);
  const [creatingBooking, setCreatingBooking] = useState(false);
  const [updatingPayment, setUpdatingPayment] = useState(false);
  const [resettingBooking, setResettingBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const fetchLists = useCallback(async () => {
    try {
      const [reqRes, actRes] = await Promise.all([
        authFetch("/api/live-sessions/admin/requests"),
        authFetch("/api/live-sessions/admin/active"),
      ]);
      if (reqRes.status === 401 || actRes.status === 401) {
        clearToken();
        onLogout();
        return;
      }
      if (reqRes.ok) setRequests(await reqRes.json());
      if (actRes.ok) setActiveSessions(await actRes.json());
    } catch {} finally {
      setLoadingList(false);
    }
  }, [onLogout]);

  const fetchSessionDetail = useCallback(async () => {
    if (!selectedSessionId) return;
    try {
      const res = await authFetch(`/api/live-sessions/admin/${selectedSessionId}`);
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
    if (selectedSessionId) {
      fetchSessionDetail();
      const interval = setInterval(fetchSessionDetail, 3000);
      return () => clearInterval(interval);
    }
  }, [selectedSessionId, fetchSessionDetail]);

  useEffect(() => {
    if (initialSessionId && initialSessionId !== selectedSessionId) {
      setSelectedSessionId(initialSessionId);
    }
  }, [initialSessionId, selectedSessionId]);

  useEffect(() => {
    liveMsgEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [sessionDetail?.messages]);

  const handleAcceptSession = async (id: number) => {
    try {
      const res = await authFetch(`/api/live-sessions/admin/${id}/accept`, {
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
    if (!searchOrigin.trim() || !searchDestination.trim() || !searchDate) return;
    setSearchingFlights(true);
    setFlightResults([]);
    try {
      const params = new URLSearchParams({
        origin: searchOrigin.trim(),
        destination: searchDestination.trim(),
        date: searchDate,
        passengers: searchPassengers,
        cabinClass: searchCabinClass,
        tripType: tripType === "round_trip" ? "round-trip" : "one-way",
      });
      if (tripType === "round_trip" && searchReturnDate) {
        params.set("returnDate", searchReturnDate);
      }
      let res = await authFetch(`/api/live-sessions/admin/search-flights?${params}`);
      if (res.status === 401) {
        res = await fetch(`/api/flights/search?${params}`, { credentials: "include" });
      }
      if (res.ok) {
        const data = await res.json();
        setFlightResults(Array.isArray(data) ? data : data.offers || data.flights || []);
      } else {
        console.error("Flight search failed:", res.status);
      }
    } catch (err) { console.error("Flight search error:", err); } finally {
      setSearchingFlights(false);
    }
  };

  const getFlightPrice = (flight: FlightResult): number => {
    const custom = customPrices[flight.id];
    if (custom && !isNaN(parseFloat(custom))) return parseFloat(custom);
    return flight.price;
  };

  const handleToggleShare = async (flight: FlightResult) => {
    if (!selectedSessionId || togglingFlight) return;
    setTogglingFlight(flight.id);
    const existingBlockId = sharedBlockMap[flight.id];

    try {
      if (existingBlockId) {
        const res = await authFetch(`/api/live-sessions/admin/blocks/${existingBlockId}`, {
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
        const res = await authFetch(`/api/live-sessions/admin/${selectedSessionId}/blocks`, {
          method: "POST",
          body: JSON.stringify({
            blockType: "search_results",
            payload: {
              flights: [flightForClient],
              searchParams: {
                origin: searchOrigin,
                destination: searchDestination,
                date: searchDate,
              },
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
    try {
      await authFetch(`/api/live-sessions/admin/blocks/${blockId}`, {
        method: "PATCH",
        body: JSON.stringify({
          payload: {
            flights: [flightForClient],
            searchParams: { origin: searchOrigin, destination: searchDestination, date: searchDate },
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
      await authFetch(`/api/live-sessions/admin/${selectedSessionId}/blocks`, {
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
      label: `${f.airline} ${f.flightNumber} (${f.originCode || searchOrigin} → ${f.destinationCode || searchDestination})`,
      value: getFlightPrice(f),
      currency: f.currency,
    }));
    const total = items.reduce((sum, i) => sum + i.value, 0);
    const currency = sharedFlightsList[0]?.currency || "USD";
    try {
      await authFetch(`/api/live-sessions/admin/${selectedSessionId}/blocks`, {
        method: "POST",
        body: JSON.stringify({
          blockType: "pricing",
          payload: {
            items: items.map((i) => ({
              label: i.label,
              value: `${i.currency} ${i.value.toFixed(2)}`,
            })),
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

  const handleSendLiveMessage = async () => {
    if (!liveMessage.trim() || !selectedSessionId || sendingMessage) return;
    setSendingMessage(true);
    try {
      await authFetch(`/api/live-sessions/admin/${selectedSessionId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: liveMessage.trim() }),
      });
      setLiveMessage("");
      await fetchSessionDetail();
    } catch {} finally {
      setSendingMessage(false);
    }
  };

  const handleCloseSession = async () => {
    if (!selectedSessionId) return;
    try {
      await authFetch(`/api/live-sessions/admin/${selectedSessionId}/close`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setSelectedSessionId(null);
      setSessionDetail(null);
      setFlightResults([]);
      setSharedBlockMap({});
      setCustomPrices({});
      await fetchLists();
    } catch {}
  };

  const sessionBookingData = (sessionDetail as any)?.session || sessionDetail;

  const handleApproveFlight = async (flight: FlightResult) => {
    if (!selectedSessionId || approvingFlight) return;
    setApprovingFlight(true);
    setBookingError(null);
    try {
      const customPrice = customPrices[flight.id];
      const price = customPrice && !isNaN(parseFloat(customPrice)) ? parseFloat(customPrice) : flight.price;
      const flightData = {
        ...flight,
        price,
        totalAmount: price.toFixed(2),
      };
      await authFetch(`/api/live-sessions/admin/${selectedSessionId}/approve-flight`, {
        method: "POST",
        body: JSON.stringify({ offerId: flight.id, flightData }),
      });
      setBookingDrawerOpen(true);
      await fetchSessionDetail();
    } catch (err: any) {
      setBookingError(err?.message || "Erro ao aprovar voo");
    } finally {
      setApprovingFlight(false);
    }
  };

  const handleRequestDocuments = async () => {
    if (!selectedSessionId || requestingDocs) return;
    setRequestingDocs(true);
    setBookingError(null);
    try {
      await authFetch(`/api/live-sessions/admin/${selectedSessionId}/request-documents`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      await fetchSessionDetail();
    } catch (err: any) {
      setBookingError(err?.message || "Erro ao solicitar documentos");
    } finally {
      setRequestingDocs(false);
    }
  };

  const handleCreateBooking = async () => {
    if (!selectedSessionId || creatingBooking) return;
    setCreatingBooking(true);
    setBookingError(null);
    try {
      await authFetch(`/api/live-sessions/admin/${selectedSessionId}/create-booking`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      await fetchSessionDetail();
    } catch (err: any) {
      setBookingError(err?.message || "Erro ao criar reserva");
    } finally {
      setCreatingBooking(false);
    }
  };

  const handleUpdatePaymentStatus = async (status: string) => {
    if (!selectedSessionId || updatingPayment) return;
    setUpdatingPayment(true);
    setBookingError(null);
    try {
      await authFetch(`/api/live-sessions/admin/${selectedSessionId}/payment-status`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      await fetchSessionDetail();
    } catch (err: any) {
      setBookingError(err?.message || "Erro ao atualizar pagamento");
    } finally {
      setUpdatingPayment(false);
    }
  };

  const handleResetBooking = async () => {
    if (!selectedSessionId || resettingBooking) return;
    setResettingBooking(true);
    setBookingError(null);
    try {
      await authFetch(`/api/live-sessions/admin/${selectedSessionId}/reset-booking`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setBookingDrawerOpen(false);
      await fetchSessionDetail();
    } catch (err: any) {
      setBookingError(err?.message || "Erro ao resetar reserva");
    } finally {
      setResettingBooking(false);
    }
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

  if (selectedSessionId) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="flex items-center gap-2 px-3 py-2 border-b bg-[#0074DE] text-white flex-shrink-0">
          <Button
            size="icon"
            variant="ghost"
            onClick={() => {
              setSelectedSessionId(null);
              setSessionDetail(null);
              setFlightResults([]);
              setSharedBlockMap({});
              setChatOpen(false);
              setCustomPrices({});
            }}
            className="text-white no-default-hover-elevate flex-shrink-0"
            data-testid="button-back-sales-list"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">
              Sessão #{selectedSessionId}
            </p>
            <p className="text-[10px] opacity-80">
              {sessionDetail?.visitorId || "Visitante"}
            </p>
          </div>
          <Button
            size="icon"
            variant="ghost"
            onClick={handleCloseSession}
            className="text-white no-default-hover-elevate flex-shrink-0"
            data-testid="button-close-session"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto min-h-0">
          <div className="p-3 border-b space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-xs font-semibold uppercase text-muted-foreground flex items-center gap-1">
                <Search className="h-3 w-3" /> Buscar Voos
              </p>
              <div className="flex gap-1 ml-auto">
                <Button
                  size="sm"
                  variant={tripType === "round_trip" ? "default" : "outline"}
                  onClick={() => setTripType("round_trip")}
                  className={tripType === "round_trip" ? "bg-[#0074DE] text-[11px] h-7" : "text-[11px] h-7"}
                  data-testid="button-trip-roundtrip"
                >
                  Ida e Volta
                </Button>
                <Button
                  size="sm"
                  variant={tripType === "one_way" ? "default" : "outline"}
                  onClick={() => setTripType("one_way")}
                  className={tripType === "one_way" ? "bg-[#0074DE] text-[11px] h-7" : "text-[11px] h-7"}
                  data-testid="button-trip-oneway"
                >
                  Só Ida
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <AdminLocationInput
                value={searchOrigin}
                onChange={setSearchOrigin}
                placeholder="De onde? (cidade ou aeroporto)"
                testId="input-search-origin"
              />
              <AdminLocationInput
                value={searchDestination}
                onChange={setSearchDestination}
                placeholder="Para onde? (cidade ou aeroporto)"
                testId="input-search-destination"
              />
            </div>

            <div className={`grid gap-2 ${tripType === "round_trip" ? "grid-cols-2" : "grid-cols-1"}`}>
              <div className="relative">
                <Calendar className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  type="date"
                  value={searchDate}
                  onChange={(e) => setSearchDate(e.target.value)}
                  className="pl-7 text-sm h-9"
                  data-testid="input-search-date"
                />
              </div>
              {tripType === "round_trip" && (
                <div className="relative">
                  <Calendar className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    type="date"
                    value={searchReturnDate}
                    onChange={(e) => setSearchReturnDate(e.target.value)}
                    className="pl-7 text-sm h-9"
                    placeholder="Volta"
                    data-testid="input-search-return-date"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <Users className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  type="number"
                  min="1"
                  max="9"
                  value={searchPassengers}
                  onChange={(e) => setSearchPassengers(e.target.value)}
                  className="pl-7 text-sm h-9"
                  data-testid="input-search-passengers"
                />
              </div>
              <Select value={searchCabinClass} onValueChange={setSearchCabinClass}>
                <SelectTrigger data-testid="select-cabin-class" className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="economy">Econ.</SelectItem>
                  <SelectItem value="premium_economy">Premium</SelectItem>
                  <SelectItem value="business">Business</SelectItem>
                  <SelectItem value="first">Primeira</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              className="w-full"
              onClick={handleSearchFlights}
              disabled={searchingFlights || !searchOrigin.trim() || !searchDestination.trim() || !searchDate}
              data-testid="button-search-flights"
            >
              {searchingFlights ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Search className="h-4 w-4 mr-2" />
              )}
              Buscar Voos
            </Button>
          </div>

          {searchingFlights && (
            <div className="flex items-center justify-center py-12">
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="h-8 w-8 animate-spin text-[#0074DE]" />
                <p className="text-sm text-muted-foreground">Buscando voos...</p>
              </div>
            </div>
          )}

          {!searchingFlights && flightResults.length > 0 && (
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs font-semibold uppercase text-muted-foreground flex items-center gap-1">
                  <Plane className="h-3 w-3" /> {flightResults.length} voo(s) encontrado(s)
                </p>
                {sharedCount > 0 && (
                  <Badge variant="secondary" className="text-[10px]">
                    {sharedCount} compartilhado(s)
                  </Badge>
                )}
              </div>
              {flightResults.map((flight) => {
                const isShared = !!sharedBlockMap[flight.id];
                const isToggling = togglingFlight === flight.id;
                const isEditing = editingPrice === flight.id;
                const customPrice = customPrices[flight.id];
                const displayPrice = getFlightPrice(flight);
                const hasCustomPrice = customPrice && !isNaN(parseFloat(customPrice)) && parseFloat(customPrice) !== flight.price;
                return (
                  <Card key={flight.id} className={`p-3 ${isShared ? "border-[#0074DE] border-2" : ""}`} data-testid={`card-flight-${flight.id}`}>
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      {flight.logoUrl && (
                        <img src={flight.logoUrl} alt={flight.airline} className="h-5 w-5 rounded" />
                      )}
                      <span className="text-sm font-semibold text-foreground">{flight.airline}</span>
                      <Badge variant="secondary" className="text-[10px]">{flight.flightNumber}</Badge>
                      {flight.stops > 0 && (
                        <Badge variant="outline" className="text-[10px]">
                          {flight.stops} parada{flight.stops > 1 ? "s" : ""}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-sm mb-1.5">
                      <div className="flex flex-col items-center">
                        <span className="font-semibold text-foreground">{formatTime(flight.departureTime)}</span>
                        <span className="text-[10px] text-muted-foreground">{flight.originCode}</span>
                      </div>
                      <div className="flex-1 flex flex-col items-center gap-0.5">
                        <span className="text-[10px] text-muted-foreground">{flight.duration}</span>
                        <div className="w-full flex items-center gap-1">
                          <div className="flex-1 border-t border-dashed border-muted-foreground/40" />
                          <Plane className="h-3 w-3 text-[#0074DE]" />
                          <div className="flex-1 border-t border-dashed border-muted-foreground/40" />
                        </div>
                        <span className="text-[10px] text-muted-foreground">
                          {flight.stops === 0 ? "Direto" : `${flight.stops} parada${flight.stops > 1 ? "s" : ""}`}
                        </span>
                      </div>
                      <div className="flex flex-col items-center">
                        <span className="font-semibold text-foreground">{formatTime(flight.arrivalTime)}</span>
                        <span className="text-[10px] text-muted-foreground">{flight.destinationCode}</span>
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t border-border space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-muted-foreground line-through">
                            {flight.currency} {flight.price.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                          </span>
                          {hasCustomPrice && (
                            <span className="text-xs font-bold text-emerald-600">
                              {flight.currency} {displayPrice.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                            </span>
                          )}
                          {!hasCustomPrice && (
                            <span className="text-sm font-bold text-[#0074DE]">
                              {flight.currency} {flight.price.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                            </span>
                          )}
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingPrice(isEditing ? null : flight.id)}
                          className="text-[11px] h-7"
                          data-testid={`button-edit-price-${flight.id}`}
                        >
                          <Pencil className="h-3 w-3 mr-1" />
                          {isEditing ? "Fechar" : "Ajustar preço"}
                        </Button>
                      </div>

                      {isEditing && (
                        <div className="flex items-center gap-2 bg-muted/50 rounded-md p-2">
                          <DollarSign className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={customPrices[flight.id] || ""}
                            onChange={(e) => setCustomPrices((prev) => ({ ...prev, [flight.id]: e.target.value }))}
                            placeholder={flight.price.toFixed(2)}
                            className="h-8 text-sm flex-1"
                            data-testid={`input-custom-price-${flight.id}`}
                          />
                          <span className="text-[10px] text-muted-foreground flex-shrink-0">{flight.currency}</span>
                          {isShared && hasCustomPrice && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleUpdateSharedPrice(flight)}
                              className="text-[10px] h-7 flex-shrink-0"
                              data-testid={`button-update-price-${flight.id}`}
                            >
                              <RefreshCw className="h-3 w-3 mr-1" />
                              Atualizar
                            </Button>
                          )}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          {flight.cabinClass && <span>{flight.cabinClass}</span>}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Button
                            size="sm"
                            variant={isShared ? "default" : "outline"}
                            onClick={() => handleToggleShare(flight)}
                            disabled={isToggling}
                            className={isShared ? "bg-[#0074DE]" : ""}
                            data-testid={`button-toggle-share-${flight.id}`}
                          >
                            {isToggling ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                            ) : isShared ? (
                              <Eye className="h-3.5 w-3.5 mr-1" />
                            ) : (
                              <Share2 className="h-3.5 w-3.5 mr-1" />
                            )}
                            {isShared ? "Visível" : "Compartilhar"}
                          </Button>
                          {(!sessionBookingData?.bookingStatus || sessionBookingData.bookingStatus === "approved" || sessionBookingData.bookingStatus === "documents_requested") && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleApproveFlight(flight)}
                              disabled={approvingFlight}
                              className="text-emerald-600 border-emerald-300 dark:border-emerald-800"
                              data-testid={`button-approve-flight-${flight.id}`}
                            >
                              {approvingFlight ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                              )}
                              Reservar
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}

              {sharedCount > 0 && (
                <Card className="p-3 border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20" data-testid="card-shared-summary">
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <Receipt className="h-4 w-4 text-emerald-600" />
                    <span className="text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                      Resumo ({sharedCount} voo{sharedCount > 1 ? "s" : ""})
                    </span>
                    <span className="ml-auto text-base font-bold text-emerald-600">
                      {sharedCurrency} {sharedTotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleSendPricingSummary}
                    disabled={sendingPricingSummary}
                    className="w-full text-[11px]"
                    data-testid="button-send-pricing-summary"
                  >
                    {sendingPricingSummary ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5 mr-1" />
                    )}
                    Enviar resumo de preços pro cliente
                  </Button>
                </Card>
              )}
            </div>
          )}

          {!searchingFlights && flightResults.length === 0 && (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
              <Plane className="h-8 w-8 mb-2 opacity-20" />
              <p className="text-xs">Busque voos para compartilhar com o cliente</p>
            </div>
          )}

          {sessionBookingData?.bookingStatus && (
            <div className="border-t border-border" data-testid="admin-booking-drawer">
              <button
                onClick={() => setBookingDrawerOpen(!bookingDrawerOpen)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 hover-elevate"
                data-testid="button-toggle-admin-booking"
              >
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-emerald-600" />
                  <span className="text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                    Reserva
                  </span>
                  <Badge variant="secondary" className="text-[10px]">
                    {sessionBookingData.bookingStatus === "approved" && "Aprovado"}
                    {sessionBookingData.bookingStatus === "documents_requested" && "Docs Solicitados"}
                    {sessionBookingData.bookingStatus === "documents_submitted" && "Docs Recebidos"}
                    {sessionBookingData.bookingStatus === "booking_created" && "Reserva Criada"}
                    {sessionBookingData.bookingStatus === "payment_pending" && "Pgto Pendente"}
                    {sessionBookingData.bookingStatus === "confirmed" && "Confirmado"}
                  </Badge>
                </div>
                {bookingDrawerOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>

              {bookingDrawerOpen && (
                <div className="px-3 pb-3 space-y-2">
                  {bookingError && (
                    <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-md p-2 text-xs text-red-600 dark:text-red-400" data-testid="booking-error">
                      {bookingError}
                    </div>
                  )}

                  {sessionBookingData.approvedFlightData && (
                    <Card className="p-2.5 border-emerald-200 dark:border-emerald-800">
                      <div className="flex items-center gap-2 text-xs flex-wrap">
                        <Plane className="h-3 w-3 text-emerald-600" />
                        <span className="font-medium text-foreground">
                          {sessionBookingData.approvedFlightData.airline} {sessionBookingData.approvedFlightData.flightNumber}
                        </span>
                        <span className="ml-auto font-bold text-emerald-600">
                          {sessionBookingData.approvedFlightData.currency} {parseFloat(sessionBookingData.approvedFlightData.totalAmount || sessionBookingData.approvedFlightData.price || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      {sessionBookingData.approvedFlightData.originCode && (
                        <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-1 flex-wrap">
                          <span>{sessionBookingData.approvedFlightData.originCode}</span>
                          <ArrowRight className="h-2.5 w-2.5" />
                          <span>{sessionBookingData.approvedFlightData.destinationCode}</span>
                          {sessionBookingData.approvedFlightData.departureTime && (
                            <span className="ml-auto">{formatTime(sessionBookingData.approvedFlightData.departureTime)}</span>
                          )}
                        </div>
                      )}
                    </Card>
                  )}

                  {(sessionBookingData.customerName || sessionBookingData.customerEmail) && (
                    <Card className="p-2.5">
                      <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1">Dados do Cliente</p>
                      <div className="space-y-0.5 text-xs">
                        {sessionBookingData.customerName && (
                          <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">Nome:</span>
                            <span className="font-medium text-foreground">{sessionBookingData.customerName}</span>
                          </div>
                        )}
                        {sessionBookingData.customerEmail && (
                          <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">Email:</span>
                            <span className="font-medium text-foreground">{sessionBookingData.customerEmail}</span>
                          </div>
                        )}
                        {sessionBookingData.customerPhone && (
                          <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">Telefone:</span>
                            <span className="font-medium text-foreground">{sessionBookingData.customerPhone}</span>
                          </div>
                        )}
                      </div>
                      {sessionBookingData.submittedDocuments?.passengers && (
                        <div className="mt-2 pt-2 border-t border-border">
                          <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1">
                            {sessionBookingData.submittedDocuments.passengers.length} Passageiro(s)
                          </p>
                          {sessionBookingData.submittedDocuments.passengers.map((pax: any, i: number) => (
                            <div key={i} className="text-xs text-foreground">
                              {`${pax.firstName || ""} ${pax.lastName || ""}`.trim()} - {pax.dateOfBirth}
                              {pax.documentNumber && ` - ${pax.documentType}: ${pax.documentNumber}`}
                              {pax.nationality && ` (${pax.nationality})`}
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>
                  )}

                  {sessionBookingData.bookingId && (
                    <div className="bg-emerald-50 dark:bg-emerald-950/30 rounded-md p-2 text-xs text-center">
                      <span className="text-muted-foreground">Ref: </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400" data-testid="text-booking-reference">
                        {sessionBookingData.referenceCode || `#${sessionBookingData.bookingId}`}
                      </span>
                    </div>
                  )}

                  {sessionBookingData.bookingStatus === "approved" && (
                    <Button
                      size="sm"
                      className="w-full bg-[#0074DE]"
                      onClick={handleRequestDocuments}
                      disabled={requestingDocs}
                      data-testid="button-request-documents"
                    >
                      {requestingDocs ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <FileText className="h-3.5 w-3.5 mr-1" />}
                      Solicitar Documentos do Cliente
                    </Button>
                  )}

                  {sessionBookingData.bookingStatus === "documents_requested" && (
                    <div className="text-center py-2">
                      <Clock className="h-5 w-5 text-amber-500 mx-auto mb-1" />
                      <p className="text-xs text-muted-foreground">Aguardando o cliente enviar os documentos...</p>
                    </div>
                  )}

                  {sessionBookingData.bookingStatus === "documents_submitted" && (
                    <Button
                      size="sm"
                      className="w-full bg-emerald-600"
                      onClick={handleCreateBooking}
                      disabled={creatingBooking}
                      data-testid="button-create-booking"
                    >
                      {creatingBooking ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <CheckCircle2 className="h-3.5 w-3.5 mr-1" />}
                      Criar Reserva
                    </Button>
                  )}

                  {sessionBookingData.bookingStatus === "booking_created" && (
                    <div className="space-y-2">
                      <p className="text-xs text-muted-foreground text-center">Reserva criada. Processe o pagamento.</p>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => handleUpdatePaymentStatus("payment_pending")}
                          disabled={updatingPayment}
                          data-testid="button-set-payment-pending"
                        >
                          Pgto Pendente
                        </Button>
                        <Button
                          size="sm"
                          className="flex-1 bg-emerald-600"
                          onClick={() => handleUpdatePaymentStatus("confirmed")}
                          disabled={updatingPayment}
                          data-testid="button-confirm-payment"
                        >
                          {updatingPayment ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <CheckCircle2 className="h-3.5 w-3.5 mr-1" />}
                          Confirmar
                        </Button>
                      </div>
                    </div>
                  )}

                  {sessionBookingData.bookingStatus === "payment_pending" && (
                    <div className="space-y-2">
                      <p className="text-xs text-amber-600 text-center font-medium">Pagamento pendente</p>
                      <Button
                        size="sm"
                        className="w-full bg-emerald-600"
                        onClick={() => handleUpdatePaymentStatus("confirmed")}
                        disabled={updatingPayment}
                        data-testid="button-confirm-payment-final"
                      >
                        {updatingPayment ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <CheckCircle2 className="h-3.5 w-3.5 mr-1" />}
                        Confirmar Pagamento
                      </Button>
                    </div>
                  )}

                  {sessionBookingData.bookingStatus === "confirmed" && (
                    <div className="text-center py-2">
                      <CheckCircle2 className="h-6 w-6 text-emerald-600 mx-auto mb-1" />
                      <p className="text-xs font-medium text-emerald-600">Reserva Confirmada!</p>
                    </div>
                  )}

                  {sessionBookingData.bookingStatus !== "confirmed" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="w-full text-xs text-muted-foreground"
                      onClick={handleResetBooking}
                      disabled={resettingBooking}
                      data-testid="button-reset-booking"
                    >
                      {resettingBooking ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <X className="h-3 w-3 mr-1" />}
                      Cancelar e Recomecar
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="p-3 border-t border-border space-y-2">
            <p className="text-xs font-semibold uppercase text-muted-foreground flex items-center gap-1">
              <StickyNote className="h-3 w-3" /> Nota para o cliente
            </p>
            <div className="flex items-center gap-2">
              <Input
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendNote();
                  }
                }}
                placeholder="Ex: Inclui 1 mala de 23kg..."
                disabled={sendingNote || !selectedSessionId}
                className="flex-1 h-8 text-sm"
                data-testid="input-admin-note"
              />
              <Button
                size="icon"
                onClick={handleSendNote}
                disabled={!noteText.trim() || sendingNote || !selectedSessionId}
                data-testid="button-send-note"
              >
                {sendingNote ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>

        <div className="flex-shrink-0 border-t border-border bg-background">
          <button
            onClick={() => setChatOpen(!chatOpen)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 hover-elevate"
            data-testid="button-toggle-chat"
          >
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-muted-foreground" />
              <span className="text-xs font-semibold uppercase text-muted-foreground">Chat</span>
              {!chatOpen && unreadCount > 0 && (
                <Badge variant="secondary" className="text-[10px]">{unreadCount}</Badge>
              )}
            </div>
            {chatOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronUp className="h-4 w-4 text-muted-foreground" />}
          </button>

          {chatOpen && (
            <div className="border-t border-border">
              <div className="max-h-40 overflow-y-auto p-2 space-y-1.5">
                {(!sessionDetail?.messages || sessionDetail.messages.length === 0) && (
                  <p className="text-xs text-muted-foreground text-center py-2">Sem mensagens</p>
                )}
                {sessionDetail?.messages?.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-1.5 ${msg.role === "client" ? "flex-row" : "flex-row-reverse"}`}
                  >
                    <div
                      className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full ${
                        msg.role === "client"
                          ? "bg-[#0074DE] text-white"
                          : "bg-emerald-600 text-white"
                      }`}
                    >
                      {msg.role === "client" ? (
                        <User className="h-2.5 w-2.5" />
                      ) : (
                        <UserCheck className="h-2.5 w-2.5" />
                      )}
                    </div>
                    <div className="max-w-[80%]">
                      <div
                        className={`rounded-xl px-2.5 py-1.5 text-xs ${
                          msg.role === "client"
                            ? "bg-muted text-foreground rounded-bl-sm"
                            : "bg-emerald-50 dark:bg-emerald-950/40 text-foreground rounded-br-sm border border-emerald-200 dark:border-emerald-800"
                        }`}
                      >
                        {msg.content}
                      </div>
                      <p className="text-[9px] text-muted-foreground mt-0.5 px-1">
                        {formatDate(msg.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
                <div ref={liveMsgEndRef} />
              </div>
              <div className="p-2 pt-0">
                <div className="flex items-center gap-2">
                  <Input
                    value={liveMessage}
                    onChange={(e) => setLiveMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendLiveMessage();
                      }
                    }}
                    placeholder="Mensagem..."
                    disabled={sendingMessage}
                    className="flex-1 h-8 text-sm"
                    data-testid="input-live-message"
                  />
                  <Button
                    size="icon"
                    onClick={handleSendLiveMessage}
                    disabled={!liveMessage.trim() || sendingMessage}
                    data-testid="button-send-live-message"
                  >
                    {sendingMessage ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-2 space-y-1">
      {loadingList ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : requests.length === 0 && activeSessions.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
          <Plane className="h-10 w-10 mb-3 opacity-20" />
          <p className="text-sm">Nenhuma sessão de vendas</p>
          <p className="text-xs mt-1">Sessões ao vivo aparecem aqui</p>
        </div>
      ) : (
        <>
          {requests.length > 0 && (
            <div className="mb-2">
              <p className="text-[10px] font-semibold uppercase text-destructive px-2 py-1">
                Solicitações ({requests.length})
              </p>
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="w-full p-3 rounded-md bg-destructive/5 border border-destructive/20 mb-1"
                  data-testid={`session-request-${req.id}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-medium text-foreground">
                      #{req.id} - {req.visitorId || "Visitante"}
                    </span>
                    <Badge variant="destructive" className="text-[10px]">Pendente</Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                      <Clock className="h-2.5 w-2.5" /> {formatDate(req.createdAt)}
                    </span>
                    <Button
                      size="sm"
                      onClick={() => handleAcceptSession(req.id)}
                      data-testid={`button-accept-session-${req.id}`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                      Aceitar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {activeSessions.length > 0 && (
            <div className="mb-2">
              <p className="text-[10px] font-semibold uppercase text-muted-foreground px-2 py-1">
                Ativas ({activeSessions.length})
              </p>
              {activeSessions.map((session) => (
                <button
                  key={session.id}
                  onClick={() => setSelectedSessionId(session.id)}
                  className="w-full text-left p-3 rounded-md hover-elevate mb-1"
                  data-testid={`session-active-${session.id}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-medium text-foreground">
                      <Plane className="h-3.5 w-3.5 inline mr-1" />
                      #{session.id} - {session.visitorId || "Visitante"}
                    </span>
                    <Badge variant="secondary" className="text-[10px]">Ativa</Badge>
                  </div>
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Clock className="h-2.5 w-2.5" /> {formatDate(session.createdAt)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function AdminMessengerPanel({
  onLogout,
  initialThreadId = null,
}: {
  onLogout: () => void;
  initialThreadId?: number | null;
}) {
  const [threads, setThreads] = useState<any[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<number | null>(initialThreadId);
  const [messages, setMessages] = useState<any[]>([]);
  const [replyText, setReplyText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchThreads = useCallback(async () => {
    try {
      const res = await authFetch("/api/admin/messenger/threads");
      if (res.status === 401) { clearToken(); onLogout(); return; }
      if (res.ok) setThreads(await res.json());
    } catch {} finally { setLoading(false); }
  }, [onLogout]);

  const fetchMessages = useCallback(async () => {
    if (!selectedThreadId) return;
    try {
      const res = await authFetch(`/api/admin/messenger/threads/${selectedThreadId}/messages`);
      if (res.ok) setMessages(await res.json());
    } catch {}
  }, [selectedThreadId]);

  useEffect(() => {
    fetchThreads();
    const interval = setInterval(fetchThreads, 8000);
    return () => clearInterval(interval);
  }, [fetchThreads]);

  useEffect(() => {
    if (selectedThreadId) {
      fetchMessages();
      const interval = setInterval(fetchMessages, 4000);
      return () => clearInterval(interval);
    }
  }, [selectedThreadId, fetchMessages]);

  useEffect(() => {
    if (initialThreadId && initialThreadId !== selectedThreadId) {
      setSelectedThreadId(initialThreadId);
    }
  }, [initialThreadId, selectedThreadId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSendReply = async () => {
    if (!replyText.trim() || !selectedThreadId || sending) return;
    setSending(true);
    try {
      await authFetch(`/api/admin/messenger/threads/${selectedThreadId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: replyText.trim() }),
      });
      setReplyText("");
      await fetchMessages();
      await fetchThreads();
    } catch {} finally { setSending(false); }
  };

  const selectedThread = threads.find(t => t.id === selectedThreadId);

  if (selectedThreadId && selectedThread) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="flex items-center gap-2 p-3 border-b bg-muted/30">
          <Button variant="ghost" size="icon" onClick={() => { setSelectedThreadId(null); setMessages([]); }} data-testid="button-back-threads">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate">{selectedThread.subject}</p>
            <p className="text-[10px] text-muted-foreground">
              {selectedThread.userName || `User ${selectedThread.userId}`}
            </p>
          </div>
          <Badge variant={selectedThread.status === "open" ? "default" : "secondary"} className="text-[10px]">
            {selectedThread.status}
          </Badge>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {messages.map((msg: any) => {
            const isAdmin = msg.senderRole === "admin";
            return (
              <div key={msg.id} className={`flex ${isAdmin ? "justify-end" : "justify-start"}`} data-testid={`admin-message-${msg.id}`}>
                <div className={`max-w-[80%] rounded-2xl px-3 py-2 ${
                  isAdmin
                    ? "bg-blue-600 text-white rounded-br-md"
                    : "bg-muted text-foreground rounded-bl-md"
                }`}>
                  <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                  <p className={`text-[10px] mt-0.5 ${isAdmin ? "text-blue-200" : "text-muted-foreground"}`}>
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
        <div className="p-2 border-t flex gap-2">
          <Input
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Responder..."
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && replyText.trim()) {
                e.preventDefault();
                handleSendReply();
              }
            }}
            data-testid="input-admin-reply"
          />
          <Button size="icon" onClick={handleSendReply} disabled={!replyText.trim() || sending} className="bg-blue-600 text-white" data-testid="button-admin-send">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-2 space-y-1">
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : threads.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
          <Mail className="h-10 w-10 mb-3 opacity-20" />
          <p className="text-sm">Nenhuma mensagem</p>
          <p className="text-xs mt-1">As mensagens dos clientes aparecem aqui</p>
        </div>
      ) : (
        threads.map((thread: any) => (
          <button
            key={thread.id}
            onClick={() => setSelectedThreadId(thread.id)}
            className="w-full text-left p-3 rounded-lg hover-elevate transition-colors border border-border"
            data-testid={`admin-thread-${thread.id}`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold truncate flex-1">{thread.subject}</p>
              <Badge variant={thread.status === "open" ? "default" : "secondary"} className="text-[10px] flex-shrink-0">
                {thread.status}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {thread.userName || `User ${thread.userId}`} — {thread.lastMessageAt ? new Date(thread.lastMessageAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""}
            </p>
          </button>
        ))
      )}
    </div>
  );
}

function runOwnerMobileAction(action: OwnerDeskMobileAlert["action"] | OwnerDeskMobileFollowUp["channel"], payload: {
  customerPhone?: string | null;
  customerEmail?: string | null;
  liveSessionId?: number | null;
  threadId?: number | null;
  actionUrl?: string;
  customerName?: string | null;
}) {
  if (action === "call" && payload.customerPhone) {
    window.location.href = `tel:${payload.customerPhone.replace(/[^\d+]/g, "")}`;
    return;
  }

  if (action === "whatsapp" && payload.customerPhone) {
    const digits = payload.customerPhone.replace(/\D+/g, "");
    const intro = payload.customerName
      ? `Oi ${payload.customerName}, aqui e a Michels Travel. Estou acompanhando seu atendimento e posso seguir com voce por aqui.`
      : "Oi, aqui e a Michels Travel. Estou acompanhando seu atendimento e posso seguir com voce por aqui.";
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(intro)}`, "_blank", "noopener,noreferrer");
    return;
  }

  if (action === "email" && payload.customerEmail) {
    window.location.href = `mailto:${payload.customerEmail}`;
    return;
  }

  if (action === "open-live-desk" && payload.liveSessionId) {
    window.location.href = `/admin-app?tab=vendas&session=${payload.liveSessionId}`;
    return;
  }

  if (action === "open-bookings") {
    window.location.href = payload.liveSessionId
      ? `/admin-app?tab=vendas&session=${payload.liveSessionId}`
      : "/admin-app?tab=vendas";
    return;
  }

  if (action === "focus-inbox") {
    window.location.href = payload.threadId
      ? `/admin-app?tab=mensagens&thread=${payload.threadId}`
      : "/admin-app?tab=mensagens";
    return;
  }

  window.location.href = payload.actionUrl || "/admin-app?tab=alertas";
}

function OwnerAlertsPanel({ onLogout }: { onLogout: () => void }) {
  const [data, setData] = useState<OwnerDeskMobileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || !("Notification" in window) || !("PushManager" in window) || !("serviceWorker" in navigator)) {
      return "unsupported";
    }
    return Notification.permission;
  });
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);

  const fetchOwnerDesk = useCallback(async () => {
    try {
      const res = await authFetch("/api/admin/owner-desk");
      if (res.status === 401) {
        clearToken();
        onLogout();
        return;
      }
      if (res.ok) {
        setData(await res.json());
      }
    } catch {} finally {
      setLoading(false);
    }
  }, [onLogout]);

  useEffect(() => {
    fetchOwnerDesk();
    const interval = setInterval(fetchOwnerDesk, 15000);
    return () => clearInterval(interval);
  }, [fetchOwnerDesk]);

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window) || !("PushManager" in window) || !("serviceWorker" in navigator)) {
      setNotificationPermission("unsupported");
      return;
    }
    setNotificationPermission(Notification.permission);
    void getOwnerPushSubscription().then((subscription) => {
      setPushEnabled(Boolean(subscription));
    }).catch(() => {
      setPushEnabled(false);
    });
  }, []);

  const enableNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window) || !("PushManager" in window) || !("serviceWorker" in navigator)) {
      return;
    }

    setPushLoading(true);
    try {
      await subscribeOwnerPush({
        authToken: getToken(),
        deviceLabel: "Owner Mobile Desk",
      });
      setNotificationPermission("granted");
      setPushEnabled(true);
    } catch {
      setNotificationPermission(Notification.permission);
    } finally {
      setPushLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-3">
      <Card className="border border-[#0074DE]/15 bg-gradient-to-br from-white to-blue-50 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#0074DE]">Owner alerts</p>
            <h2 className="mt-2 text-lg font-bold text-foreground">{data?.mobileDeck.headline || "Radar carregado"}</h2>
            <p className="mt-2 text-xs text-muted-foreground">
              {data?.summary.alertingNow || 0} alertas ativos · {data?.summary.overdueFollowUps || 0} follow-ups vencidos · {data?.summary.liveNow || 0} ao vivo
            </p>
          </div>
          {!pushEnabled && notificationPermission !== "unsupported" ? (
            <Button size="sm" variant="outline" className="gap-2" onClick={enableNotifications} disabled={pushLoading}>
              <BellRing className="h-4 w-4" />
              {pushLoading ? "Ligando push..." : "Ativar push"}
            </Button>
          ) : notificationPermission === "unsupported" ? (
            <Badge variant="outline" className="border-slate-200 text-slate-500">
              Push indisponivel
            </Badge>
          ) : (
            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">
              <BellRing className="h-3 w-3 mr-1" />
              Push ativo
            </Badge>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-3">
            <p className="text-[10px] uppercase tracking-[0.16em] text-red-600">Criticos</p>
            <p className="mt-1 text-2xl font-bold text-red-700">{data?.mobileDeck.criticalCount || 0}</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
            <p className="text-[10px] uppercase tracking-[0.16em] text-amber-700">Proximos</p>
            <p className="mt-1 text-2xl font-bold text-amber-800">{data?.mobileDeck.dueSoonCount || 0}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
            <p className="text-[10px] uppercase tracking-[0.16em] text-emerald-700">Quentes</p>
            <p className="mt-1 text-2xl font-bold text-emerald-800">{data?.summary.hotCases || 0}</p>
          </div>
          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-3">
            <p className="text-[10px] uppercase tracking-[0.16em] text-blue-700">Senior</p>
            <p className="mt-1 text-2xl font-bold text-blue-800">{data?.summary.seniorCases || 0}</p>
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <p className="text-sm font-semibold">Alertas do momento</p>
            <p className="text-xs text-muted-foreground">Quem merece sua voz agora</p>
          </div>
          <Flame className="h-4 w-4 text-red-500" />
        </div>
        <div className="space-y-2">
          {data?.alerts?.length ? data.alerts.slice(0, 5).map((alert) => (
            <div key={alert.id} className="rounded-2xl border border-border p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold">{alert.title}</p>
                    <Badge className={
                      alert.level === "critical"
                        ? "bg-red-50 text-red-700 border-red-200"
                        : alert.level === "attention"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-blue-50 text-blue-700 border-blue-200"
                    }>
                      {alert.level}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {(alert.customerName || "Cliente")} {alert.route ? `· ${alert.route}` : ""} · {formatRelativeMoment(alert.triggeredAt)}
                  </p>
                </div>
                <Badge variant="secondary">{alert.heatScore}</Badge>
              </div>
              <p className="text-sm mt-2">{alert.summary}</p>
              <div className="flex gap-2 mt-3 flex-wrap">
                <Button size="sm" onClick={() => runOwnerMobileAction(alert.action, alert)}>
                  {alert.actionLabel}
                </Button>
                {alert.customerPhone && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => runOwnerMobileAction("call", alert)}>
                      <Phone className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => runOwnerMobileAction("whatsapp", alert)}>
                      <MessageSquare className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </div>
            </div>
          )) : (
            <p className="text-sm text-muted-foreground">Sem alertas fortes agora.</p>
          )}
        </div>
      </Card>

      <Card className="p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <p className="text-sm font-semibold">Fila de follow-up</p>
            <p className="text-xs text-muted-foreground">Quem voce deve tocar depois</p>
          </div>
          <Wallet className="h-4 w-4 text-amber-600" />
        </div>
        <div className="space-y-2">
          {data?.followUps?.length ? data.followUps.slice(0, 6).map((item) => (
            <div key={item.id} className="rounded-2xl border border-border p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold">{item.customerName || "Cliente"}</p>
                    <Badge className={
                      item.urgency === "overdue"
                        ? "bg-red-50 text-red-700 border-red-200"
                        : item.urgency === "soon"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                    }>
                      {item.urgency === "overdue" ? "Vencido" : item.urgency === "soon" ? "Agora" : "Planejado"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {item.route || "Rota em aberto"} · {formatRelativeMoment(item.dueAt)}
                  </p>
                </div>
                {item.customerPhone && <Phone className="h-4 w-4 text-muted-foreground" />}
                {!item.customerPhone && item.customerEmail && <Mail className="h-4 w-4 text-muted-foreground" />}
                {!item.customerPhone && !item.customerEmail && <Smartphone className="h-4 w-4 text-muted-foreground" />}
              </div>
              <p className="text-sm mt-2">{item.reason}</p>
              <div className="flex gap-2 mt-3 flex-wrap">
                <Button size="sm" onClick={() => runOwnerMobileAction(item.channel, item)}>
                  {item.actionLabel}
                </Button>
                {item.customerPhone && (
                  <Button size="sm" variant="outline" onClick={() => runOwnerMobileAction("whatsapp", item)}>
                    <MessageSquare className="h-4 w-4 mr-1" />
                    WhatsApp
                  </Button>
                )}
              </div>
            </div>
          )) : (
            <p className="text-sm text-muted-foreground">Sem fila pendente agora.</p>
          )}
        </div>
      </Card>
    </div>
  );
}

function ChatApp({ onLogout }: { onLogout: () => void }) {
  const initialTargetRef = useRef(readAdminAppTarget());
  const [activeTab, setActiveTab] = useState<AdminAppTab>(initialTargetRef.current.tab);
  const [targetSessionId, setTargetSessionId] = useState<number | null>(initialTargetRef.current.sessionId);
  const [targetThreadId, setTargetThreadId] = useState<number | null>(initialTargetRef.current.threadId);
  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedMessages, setSelectedMessages] = useState<Message[]>([]);
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchConversations = useCallback(async () => {
    try {
      const res = await authFetch("/api/admin/chatbot/conversations");
      if (res.status === 401) {
        clearToken();
        onLogout();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setConversations(data);
      }
    } catch {} finally {
      setLoading(false);
    }
  }, [onLogout]);

  const fetchMessages = useCallback(async () => {
    if (!selectedConvId) return;
    try {
      const res = await authFetch(`/api/admin/chatbot/conversations/${selectedConvId}/messages`);
      if (res.ok) {
        const data = await res.json();
        setSelectedMessages(data);
      }
    } catch {}
  }, [selectedConvId]);

  useEffect(() => {
    fetchConversations();
    const interval = setInterval(fetchConversations, 5000);
    return () => clearInterval(interval);
  }, [fetchConversations]);

  useEffect(() => {
    if (selectedConvId) {
      fetchMessages();
      const interval = setInterval(fetchMessages, 3000);
      return () => clearInterval(interval);
    }
  }, [selectedConvId, fetchMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedMessages]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const syncFromUrl = () => {
      const target = readAdminAppTarget();
      setActiveTab(target.tab);
      setTargetSessionId(target.sessionId);
      setTargetThreadId(target.threadId);
    };

    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  const selectedConv = conversations.find((c) => c.id === selectedConvId);
  const escalatedConvs = conversations.filter((c) => c.escalated && !c.resolved);
  const otherConvs = conversations.filter((c) => !c.escalated && !c.resolved);
  const resolvedConvs = conversations.filter((c) => c.resolved);

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch {
      return dateStr;
    }
  };

  const getLastMessage = (conv: Conversation) => {
    if (conv.messages.length === 0) return "Sem mensagens";
    const last = conv.messages[conv.messages.length - 1];
    return last.content.substring(0, 50) + (last.content.length > 50 ? "..." : "");
  };

  const handleSendReply = async () => {
    if (!reply.trim() || !selectedConvId || sending) return;
    setSending(true);
    try {
      await authFetch("/api/admin/chatbot/reply", {
        method: "POST",
        body: JSON.stringify({ conversationId: selectedConvId, content: reply.trim() }),
      });
      setReply("");
      await fetchMessages();
      await fetchConversations();
    } catch {} finally {
      setSending(false);
    }
  };

  const handleResolve = async () => {
    if (!selectedConvId) return;
    try {
      await authFetch(`/api/admin/chatbot/escalations/${selectedConvId}/resolve`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      await fetchConversations();
    } catch {}
  };

  const renderConversationItem = (conv: Conversation) => {
    const lastMsg = conv.messages[conv.messages.length - 1];
    const isFromUser = lastMsg?.role === "user";
    const hasUnread = conv.escalated && !conv.resolved;

    return (
      <button
        key={conv.id}
        onClick={() => setSelectedConvId(conv.id)}
        className={`w-full text-left p-3 rounded-md transition-colors ${
          selectedConvId === conv.id
            ? "bg-[#0074DE]/10 border border-[#0074DE]/30"
            : "hover-elevate"
        }`}
        data-testid={`conv-item-${conv.id}`}
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-sm font-medium text-foreground truncate">
            #{conv.id} - {conv.visitorId || "Visitante"}
          </span>
          {conv.escalated && !conv.resolved && (
            <Badge variant="destructive" className="text-[10px] px-1.5 py-0 flex-shrink-0">
              <AlertTriangle className="h-2.5 w-2.5 mr-0.5" />
              !
            </Badge>
          )}
          {conv.resolved && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 flex-shrink-0">
              <CheckCircle2 className="h-2.5 w-2.5" />
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground truncate">{getLastMessage(conv)}</p>
        <div className="flex items-center gap-1 mt-1 text-[10px] text-muted-foreground">
          <Clock className="h-2.5 w-2.5" />
          {formatDate(conv.createdAt)}
          {isFromUser && hasUnread && (
            <span className="ml-auto bg-destructive text-destructive-foreground rounded-full h-4 w-4 flex items-center justify-center text-[9px] font-bold">!</span>
          )}
          {!hasUnread && <span className="ml-auto">{conv.messages.length}</span>}
        </div>
      </button>
    );
  };

  const chatView = (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center gap-2 p-3 border-b bg-[#0074DE] text-white">
        <Button
          size="icon"
          variant="ghost"
          onClick={() => setSelectedConvId(null)}
          className="text-white no-default-hover-elevate flex-shrink-0"
          data-testid="button-back-to-list"
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">
            #{selectedConvId} {selectedConv?.visitorId ? `(${selectedConv.visitorId})` : ""}
          </p>
          <p className="text-[10px] opacity-80">
            {selectedConv?.language || "pt"} | {selectedConv ? formatDate(selectedConv.createdAt) : ""}
          </p>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {selectedConv?.escalated && !selectedConv?.resolved && (
            <Button
              size="icon"
              variant="ghost"
              onClick={handleResolve}
              className="text-white no-default-hover-elevate"
              data-testid="button-resolve"
            >
              <CheckCircle2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {selectedMessages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-2 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}
          >
            <div
              className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full ${
                msg.role === "user"
                  ? "bg-[#0074DE] text-white"
                  : msg.role === "admin"
                  ? "bg-emerald-600 text-white"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {msg.role === "user" ? (
                <User className="h-3.5 w-3.5" />
              ) : msg.role === "admin" ? (
                <UserCheck className="h-3.5 w-3.5" />
              ) : (
                <Bot className="h-3.5 w-3.5" />
              )}
            </div>
            <div className="max-w-[80%]">
              <div
                className={`rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-[#0074DE] text-white rounded-br-md"
                    : msg.role === "admin"
                    ? "bg-emerald-50 dark:bg-emerald-950/40 text-foreground rounded-bl-md border border-emerald-200 dark:border-emerald-800"
                    : "bg-muted text-foreground rounded-bl-md"
                }`}
              >
                {msg.role === "admin" && (
                  <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 block mb-0.5">
                    Você
                  </span>
                )}
                {msg.content.replace(/\[ESCALATE\]/gi, "").replace(/\[AGENT:.*?\]/g, "").trim()}
              </div>
              <p className="text-[10px] text-muted-foreground mt-0.5 px-1">
                {formatDate(msg.createdAt)}
              </p>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="border-t p-3 pb-safe">
        <div className="flex items-center gap-2">
          <Input
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSendReply();
              }
            }}
            placeholder="Responder..."
            disabled={sending}
            className="flex-1"
            data-testid="input-reply"
          />
          <Button
            size="icon"
            onClick={handleSendReply}
            disabled={!reply.trim() || sending}
            data-testid="button-send"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
      </div>
    </div>
  );

  if (selectedConvId) return chatView;

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex flex-col border-b bg-[#0074DE] text-white">
        <div className="flex items-center gap-2 p-3">
          <Headphones className="h-5 w-5" />
          <span className="text-sm font-semibold flex-1">Atendimento</span>
          {activeTab === "chat" && escalatedConvs.length > 0 && (
            <Badge variant="destructive" className="text-[10px]" data-testid="badge-pending-count">
              {escalatedConvs.length}
            </Badge>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="text-white no-default-hover-elevate"
            onClick={activeTab === "chat" ? fetchConversations : undefined}
            data-testid="button-refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="text-white no-default-hover-elevate"
            onClick={() => { clearToken(); onLogout(); }}
            data-testid="button-logout"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex px-3 pb-2 gap-1">
          <button
            onClick={() => setActiveTab("alertas")}
            className={`flex-1 text-xs font-medium py-1.5 rounded-md transition-colors ${
              activeTab === "alertas"
                ? "bg-white/20 text-white"
                : "text-white/60 hover:text-white/80"
            }`}
          >
            <BellRing className="h-3.5 w-3.5 inline mr-1" />
            Alertas
          </button>
          <button
            onClick={() => setActiveTab("chat")}
            className={`flex-1 text-xs font-medium py-1.5 rounded-md transition-colors ${
              activeTab === "chat"
                ? "bg-white/20 text-white"
                : "text-white/60 hover:text-white/80"
            }`}
            data-testid="tab-chat"
          >
            <MessageSquare className="h-3.5 w-3.5 inline mr-1" />
            Chat
          </button>
          <button
            onClick={() => setActiveTab("vendas")}
            className={`flex-1 text-xs font-medium py-1.5 rounded-md transition-colors ${
              activeTab === "vendas"
                ? "bg-white/20 text-white"
                : "text-white/60 hover:text-white/80"
            }`}
            data-testid="tab-vendas"
          >
            <Plane className="h-3.5 w-3.5 inline mr-1" />
            Vendas
          </button>
          <button
            onClick={() => setActiveTab("mensagens")}
            className={`flex-1 text-xs font-medium py-1.5 rounded-md transition-colors ${
              activeTab === "mensagens"
                ? "bg-white/20 text-white"
                : "text-white/60 hover:text-white/80"
            }`}
            data-testid="tab-mensagens"
          >
            <Mail className="h-3.5 w-3.5 inline mr-1" />
            Mensagens
          </button>
        </div>
      </div>

      {activeTab === "alertas" ? (
        <OwnerAlertsPanel onLogout={onLogout} />
      ) : activeTab === "vendas" ? (
        <LiveSalesPanel onLogout={onLogout} initialSessionId={targetSessionId} />
      ) : activeTab === "mensagens" ? (
        <AdminMessengerPanel onLogout={onLogout} initialThreadId={targetThreadId} />
      ) : (
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <MessageSquare className="h-10 w-10 mb-3 opacity-20" />
              <p className="text-sm">Nenhuma conversa</p>
              <p className="text-xs mt-1">As novas conversas aparecem aqui</p>
            </div>
          ) : (
            <>
              {escalatedConvs.length > 0 && (
                <div className="mb-2">
                  <p className="text-[10px] font-semibold uppercase text-destructive px-2 py-1">
                    Aguardando ({escalatedConvs.length})
                  </p>
                  {escalatedConvs.map(renderConversationItem)}
                </div>
              )}
              {otherConvs.length > 0 && (
                <div className="mb-2">
                  <p className="text-[10px] font-semibold uppercase text-muted-foreground px-2 py-1">
                    Ativas ({otherConvs.length})
                  </p>
                  {otherConvs.map(renderConversationItem)}
                </div>
              )}
              {resolvedConvs.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold uppercase text-muted-foreground px-2 py-1">
                    Resolvidas ({resolvedConvs.length})
                  </p>
                  {resolvedConvs.map(renderConversationItem)}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminApp() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setAuthenticated(false);
      return;
    }
    fetch("/api/admin-app/me", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (res.ok) {
          setAuthenticated(true);
        } else {
          clearToken();
          setAuthenticated(false);
        }
      })
      .catch(() => {
        setAuthenticated(false);
      });
  }, []);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  if (authenticated === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0074DE]">
        <Loader2 className="h-8 w-8 animate-spin text-white" />
      </div>
    );
  }

  if (!authenticated) {
    return <LoginScreen onLogin={() => setAuthenticated(true)} />;
  }

  return (
    <div className="h-screen flex flex-col bg-background">
      <ChatApp onLogout={() => setAuthenticated(false)} />
    </div>
  );
}

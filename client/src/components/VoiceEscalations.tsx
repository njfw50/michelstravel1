import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Phone, Clock, CheckCircle2, AlertTriangle, MessageSquare } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { FilterChip, Kpi, KpiStrip, OwnerDot, StatePanel } from "@/components/admin-terminal";

interface VoiceEscalation {
  id: number;
  type: string;
  reason: string;
  customerPhone?: string;
  summary?: string;
  callSid?: string;
  status: 'pending' | 'in_progress' | 'resolved';
  notes?: string;
  createdAt: string;
  resolvedAt?: string;
}

export function VoiceEscalations() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedEscalation, setSelectedEscalation] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data: escalations = [], isLoading } = useQuery<VoiceEscalation[]>({
    queryKey: ['/api/voice/escalations'],
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, status, notes }: { id: number; status: string; notes?: string }) => {
      const res = await fetch(`/api/voice/escalations/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, notes }),
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Falha ao atualizar a escalada');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/voice/escalations'] });
      toast({
        title: "Escalada atualizada",
        description: "Status salvo.",
      });
      setSelectedEscalation(null);
      setNotes("");
    },
    onError: (error: Error) => {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return <Badge variant="destructive"><AlertTriangle className="w-3 h-3 mr-1" />Pendente</Badge>;
      case 'in_progress':
        return <Badge variant="default"><Clock className="w-3 h-3 mr-1" />Em atendimento</Badge>;
      case 'resolved':
        return <Badge variant="secondary"><CheckCircle2 className="w-3 h-3 mr-1" />Resolvida</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  if (isLoading) {
    return <StatePanel kind="loading" title="Carregando escaladas de voz" detail="Fonte: GET /api/voice/escalations" />;
  }

  const pendingCount = escalations.filter(e => e.status === 'pending').length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold flex items-center gap-2">
          <Phone className="w-6 h-6" />
          Escaladas de voz
          {pendingCount > 0 && (
            <Badge variant="destructive" className="ml-2">{pendingCount} pendente(s)</Badge>
          )}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <OwnerDot owner="michel" label="Michel · resolve" />
        <OwnerDot owner="ai" label="Voz IA · escalou" />
      </div>
      <KpiStrip>
        <Kpi label="Pendentes" value={pendingCount} tone={pendingCount > 0 ? "risk" : "good"} sub="aguardando humano" />
        <Kpi label="Em atendimento" value={escalations.filter(e => e.status === "in_progress").length} sub="operador atuando" />
        <Kpi label="Resolvidas" value={escalations.filter(e => e.status === "resolved").length} sub="na fonte" />
        <Kpi label="Total" value={escalations.length} sub="fonte: /api/voice/escalations" />
      </KpiStrip>
      <div className="flex flex-wrap gap-2">
        {[["all", "Todas"], ["pending", "Pendentes"], ["in_progress", "Em atendimento"], ["resolved", "Resolvidas"]].map(([id, label]) => (
          <FilterChip key={id} active={statusFilter === id} onClick={() => setStatusFilter(id)}
            count={id === "all" ? escalations.length : escalations.filter(e => e.status === id).length}>{label}</FilterChip>
        ))}
      </div>
      {escalations.filter(e => statusFilter === "all" || e.status === statusFilter).length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            <Phone className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>Nenhuma escalada registrada.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {escalations.filter(e => statusFilter === "all" || e.status === statusFilter).map((escalation) => (
            <Card key={escalation.id} className={escalation.status === 'pending' ? 'border-red-500' : ''}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <MessageSquare className="w-5 h-5" />
                      Escalada #{escalation.id}
                      {getStatusBadge(escalation.status)}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground">
                      {format(new Date(escalation.createdAt), 'PPpp')}
                    </p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-2">
                  <div>
                    <span className="font-semibold">Motivo:</span> {escalation.reason}
                  </div>
                  {escalation.customerPhone && (
                    <div>
                      <span className="font-semibold">Telefone do cliente:</span>{' '}
                      <a href={`tel:${escalation.customerPhone}`} className="text-blue-600 hover:underline">
                        {escalation.customerPhone}
                      </a>
                    </div>
                  )}
                  {escalation.summary && (
                    <div>
                      <span className="font-semibold">Resumo:</span>
                      <p className="mt-1 text-sm bg-muted p-3 rounded">{escalation.summary}</p>
                    </div>
                  )}
                  {escalation.notes && (
                    <div>
                      <span className="font-semibold">Notas:</span>
                      <p className="mt-1 text-sm bg-muted p-3 rounded">{escalation.notes}</p>
                    </div>
                  )}
                  {escalation.resolvedAt && (
                    <div className="text-sm text-muted-foreground">
                      Resolvida em {format(new Date(escalation.resolvedAt), 'PPpp')}
                    </div>
                  )}
                </div>

                {selectedEscalation === escalation.id ? (
                  <div className="space-y-3 border-t pt-4">
                    <Textarea
                      placeholder="Notas sobre esta escalada…"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={3}
                    />
                    <div className="flex flex-wrap gap-2">
                      {escalation.status === 'pending' && (
                        <Button
                          onClick={() => updateMutation.mutate({
                            id: escalation.id,
                            status: 'in_progress',
                            notes
                          })}
                          disabled={updateMutation.isPending}
                        >
                          Marcar em atendimento
                        </Button>
                      )}
                      <Button
                        onClick={() => updateMutation.mutate({
                          id: escalation.id,
                          status: 'resolved',
                          notes
                        })}
                        disabled={updateMutation.isPending}
                        variant="default"
                      >
                        Marcar resolvida
                      </Button>
                      <Button
                        onClick={() => {
                          setSelectedEscalation(null);
                          setNotes("");
                        }}
                        variant="outline"
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : (
                  escalation.status !== 'resolved' && (
                    <Button
                      onClick={() => {
                        setSelectedEscalation(escalation.id);
                        setNotes(escalation.notes || "");
                      }}
                      variant="outline"
                      size="sm"
                    >
                      Atualizar status
                    </Button>
                  )
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

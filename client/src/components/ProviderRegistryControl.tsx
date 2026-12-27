import React, { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Lock, Plug, Plus, Save } from "lucide-react";
import { Switch } from "@/components/ui/switch";

// Descrição por API (presidente 27/dez/2026): Nuitee é a nova, Duffel a
// antiga. Tudo em teste até ele definir; ao definir, ele vira a chave
// aqui no admin para a API usada e para produção.
const PROVIDER_DESCRICAO: Record<string, string> = {
  nuitee: "API nova — voos, hotéis e experiências. Teste = sandbox (chave sand_), nunca cobra real. Produção = chave prod_, cobra real no cartão do cliente.",
  duffel: "API antiga — voos e stays. Teste = token duffel_test_, nunca cobra real. Produção = token live, cobra real.",
};

// Registro extensível de provedores (presidente 21/dez/2026): cadastrar
// outras companhias além de Duffel/Nuitee; liga/desliga e teste/produção
// por provedor; tarifas da agência editáveis, do provedor bloqueadas.
// Chaves: só nome da variável de ambiente — valor nunca aqui.
export function ProviderRegistryControl() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["/api/admin/providers"] });
  const [providers, setProviders] = useState<any[]>([]);
  useEffect(() => { if ((data as any)?.providers) setProviders(structuredClone((data as any).providers)); }, [data]);

  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", "/api/admin/providers", { providers })).json(),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/admin/providers"] }); toast({ title: "Provedores salvos" }); },
    onError: (e: any) => toast({ title: "Não salvou", description: e?.message || "Verifique chaves/modo.", variant: "destructive" }),
  });

  if (isLoading) return <div className="h-48 animate-pulse bg-white/5 rounded-[5px]" />;
  const patch = (i: number, p: any) => setProviders((prev) => prev.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const patchTariff = (i: number, ti: number, value: string) =>
    setProviders((prev) => prev.map((x, j) => j !== i ? x : { ...x, tariffs: x.tariffs.map((t: any, k: number) => k === ti ? { ...t, value: parseFloat(value) || 0 } : t) }));

  return (
    <Card className="glass-card border-white/5 overflow-hidden shadow-2xl">
      <CardHeader className="p-4 border-b border-white/10">
        <CardTitle className="text-xl font-bold text-white uppercase tracking-tight flex items-center gap-2"><Plug className="h-5 w-5" /> Provedores de API</CardTitle>
        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Liga/desliga · teste/produção · tarifas — preço ao cliente já embutido</p>
      </CardHeader>
      <CardContent className="p-6 space-y-6">
        {providers.map((p, i) => (
          <div key={p.id} className="border border-white/10 rounded-[5px] p-4 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Input value={p.name} onChange={(e) => patch(i, { name: e.target.value })} className="w-48 bg-slate-950/40 text-white" aria-label="Nome do provedor" />
              <Badge>{p.gate?.canSell ? (p.mode === "test" ? "TESTE ativo" : "PRODUÇÃO ativa") : `não vende: ${p.gate?.reason ?? "desligado"}`}</Badge>
              <label className="text-white text-sm flex items-center gap-2">
                <Switch checked={!!p.enabled} onCheckedChange={(v) => patch(i, { enabled: v })} aria-label={`Liga/desliga ${p.name}`} />
                {p.enabled ? "Ligado" : "Desligado"}
              </label>
              <label className="text-white text-sm flex items-center gap-2">
                <span className={p.mode === "test" ? "font-bold text-emerald-300" : "text-slate-400"}>Teste</span>
                <Switch checked={p.mode === "production"} onCheckedChange={(v) => patch(i, { mode: v ? "production" : "test" })} aria-label={`Teste ou produção ${p.name}`} />
                <span className={p.mode === "production" ? "font-bold text-amber-300" : "text-slate-400"}>Produção</span>
              </label>
              <span className="text-xs text-slate-400">{(p.verticals ?? []).join(" · ")}</span>
              {p.id === "nuitee" && <span className="text-xs text-amber-300">Dashboard Nuitee: Stays 8,5% · Flights/Experiences 0% (margem só aqui, sem duplicar) · webhook /api/webhooks/nuitee</span>}
              <span className="text-xs text-slate-400">{p.checkout === "stripe_direct" ? "Stripe direto" : p.checkout === "provider_merchant_of_record" ? "Merchant of record do provedor" : "Checkout próprio"}</span>
            </div>
            {PROVIDER_DESCRICAO[p.id] && <p className="text-sm text-slate-300">{PROVIDER_DESCRICAO[p.id]}</p>}
            <p className="text-xs text-slate-400">Chave do modo escolhido: <strong className="text-white">{p.mode === "test" ? p.testKeyEnv : p.productionKeyEnv}</strong> {(p.mode === "test" ? p.testKeyPresent : p.productionKeyPresent) ? "✓ presente" : "— AUSENTE: sem ela não liga nem vende (fail-closed)"}. Valor da chave nunca aparece aqui. Estado salvo persiste no painel; salvar é o que vira a chave.</p>
            {p.mode === "production" && <p className="text-sm font-bold text-amber-300">⚠ Modo PRODUÇÃO selecionado: ao salvar ligado, cobrança real passa a valer nesta API.</p>}
            <div className="grid sm:grid-cols-2 gap-3">
              <div><Label className="text-slate-400 text-xs">Env chave teste {p.testKeyPresent ? "✓ presente" : "— ausente"}</Label>
                <Input value={p.testKeyEnv} onChange={(e) => patch(i, { testKeyEnv: e.target.value })} className="bg-slate-950/40 text-white" /></div>
              <div><Label className="text-slate-400 text-xs">Env chave produção {p.productionKeyPresent ? "✓ presente" : "— ausente"}</Label>
                <Input value={p.productionKeyEnv} onChange={(e) => patch(i, { productionKeyEnv: e.target.value })} className="bg-slate-950/40 text-white" /></div>
            </div>
            <div className="space-y-2">
              {p.tariffs?.map((t: any, ti: number) => (
                <div key={t.id} className="flex items-center gap-3">
                  <span className="text-sm text-slate-300 flex-1">{t.label}</span>
                  {t.owner === "provider" ? (
                    <span className="text-sm text-amber-300 flex items-center gap-1"><Lock className="h-3 w-3" /> {t.value} (bloqueada)</span>
                  ) : (
                    <Input type="number" step="0.01" value={t.value} onChange={(e) => patchTariff(i, ti, e.target.value)} className="w-28 bg-slate-950/40 text-white" aria-label={t.label} />
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => setProviders((prev) => [...prev, { id: `provedor-${prev.length + 1}`, name: "Nova companhia", enabled: false, mode: "test", testKeyEnv: "NEW_PROVIDER_TEST_KEY", productionKeyEnv: "NEW_PROVIDER_LIVE_KEY", checkout: "other", verticals: ["flights"], tariffs: [] }])}>
            <Plus className="h-4 w-4 mr-2" /> Cadastrar companhia
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}><Save className="h-4 w-4 mr-2" /> Salvar provedores</Button>
        </div>
      </CardContent>
    </Card>
  );
}

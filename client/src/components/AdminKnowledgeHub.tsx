import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Plus, Trash2, Search, BookOpen, Save, RefreshCw } from "lucide-react";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { FilterChip, Kpi, KpiStrip, OwnerDot, SortSelect, StatePanel } from "@/components/admin-terminal";

export function AdminKnowledgeHub() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [kbSort, setKbSort] = useState("recent");
  const [expandedId, setExpandedId] = useState<any>(null);
  const [newEntry, setNewEntry] = useState({ category: "flights", question: "", answer: "", tags: "" });

  const { data: entries, isLoading, isError, refetch } = useQuery<any[]>({
    queryKey: ["/api/admin/knowledge-base"],
  });

  const createMutation = useMutation({
    mutationFn: async (entry: any) => {
      const res = await apiRequest("POST", "/api/admin/knowledge-base", entry);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/knowledge-base"] });
      toast({ title: "Treinado com Sucesso", description: "A IA agora conhece essa regra de negócio." });
      setIsAdding(false);
      setNewEntry({ category: "flights", question: "", answer: "", tags: "" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/admin/knowledge-base/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/knowledge-base"] });
      toast({ title: "Removido", description: "Conhecimento deletado do banco da IA." });
    },
  });

  const categories = Array.from(new Set((entries || []).map((e) => e.category).filter(Boolean)));
  const filtered = (entries || [])
    .filter(e =>
      (categoryFilter === "all" || e.category === categoryFilter) &&
      (e.question?.toLowerCase().includes(search.toLowerCase()) ||
       e.answer?.toLowerCase().includes(search.toLowerCase()) ||
       e.category?.toLowerCase().includes(search.toLowerCase()))
    )
    .sort((a, b) => kbSort === "category"
      ? String(a.category).localeCompare(String(b.category))
      : new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <OwnerDot owner="ai" label="Dot de IA · aprende daqui" />
        <OwnerDot owner="michel" label="Michel · aprova o que entra" />
        <span className="text-xs font-medium text-slate-400">Publicar conhecimento é ação do Michel; a IA nunca fecha, reserva ou cobra.</span>
      </div>
      <KpiStrip>
        <Kpi label="Entradas ativas" value={entries ? entries.length : null} sub="fonte: /api/admin/knowledge-base" />
        <Kpi label="Categorias" value={entries ? categories.length : null} sub={categories.slice(0, 3).join(" · ") || "indisponível"} />
        <Kpi label="Última atualização" value={entries?.length ? new Date(Math.max(...entries.map((e) => new Date(e.updatedAt || 0).getTime()))).toLocaleDateString("pt-BR") : null} sub="maior updatedAt da fonte" />
        <Kpi label="No filtro atual" value={entries ? filtered.length : null} sub="busca + categoria" />
      </KpiStrip>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-black tracking-tight text-white">Base de conhecimento da IA</h2>
          <p className="text-sm text-slate-400 font-medium">Regras de negócio, FAQs e instruções oficiais do atendimento.</p>
        </div>
        <Button 
          onClick={() => setIsAdding(!isAdding)} 
          variant="outline" 
          className={`rounded-[5px] px-4 min-h-11 font-bold transition-all border-white/10 ${isAdding ? 'bg-rose-500/10 text-rose-400 border-rose-500/30' : 'bg-white/5 text-white hover:bg-white/10'}`}
        >
          {isAdding ? "Cancelar Treino" : <><Plus className="mr-2 h-4 w-4" /> Novo Conhecimento</>}
        </Button>
      </div>

      {isAdding && (
        <Card className="bg-slate-900/60 backdrop-blur-2xl border-indigo-500/30 shadow-[0_0_40px_rgba(99,102,241,0.15)] rounded-3xl overflow-hidden animate-in zoom-in-95 duration-300">
          <CardHeader className="border-b border-indigo-500/20 bg-indigo-500/5 pb-8">
            <CardTitle className="text-xl font-bold text-white tracking-tight">Manual de Instruções da IA</CardTitle>
            <CardDescription className="text-indigo-300/60">Quanto mais específico for o treino, melhor será o atendimento automático.</CardDescription>
          </CardHeader>
          <CardContent className="p-8 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <label className="text-xs font-black text-slate-500 uppercase tracking-widest px-1">Categoria do Módulo</label>
                <Input 
                  value={newEntry.category} 
                  onChange={e => setNewEntry({...newEntry, category: e.target.value})}
                  placeholder="ex.: voos, cancelamento, vistos"
                  className="bg-slate-950/50 border-white/10 rounded-2xl h-12 text-white placeholder:text-slate-700 focus:border-indigo-500/50"
                />
              </div>
              <div className="space-y-2.5">
                <label className="text-xs font-black text-slate-500 uppercase tracking-widest px-1">Tags (palavras-chave)</label>
                <Input 
                  value={newEntry.tags} 
                  onChange={e => setNewEntry({...newEntry, tags: e.target.value})}
                  placeholder="ex.: europa, low-cost, reembolso"
                  className="bg-slate-950/50 border-white/10 rounded-2xl h-12 text-white placeholder:text-slate-700 focus:border-indigo-500/50"
                />
              </div>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs font-black text-slate-500 uppercase tracking-widest px-1">Gatilho / Pergunta / Padrão</label>
              <Input 
                value={newEntry.question} 
                onChange={e => setNewEntry({...newEntry, question: e.target.value})}
                placeholder="Como faço para alterar minha reserva?"
                className="bg-slate-950/50 border-white/10 rounded-2xl h-12 text-white placeholder:text-slate-700 focus:border-indigo-500/50 font-semibold"
              />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs font-black text-slate-500 uppercase tracking-widest px-1">Instrução Oficial / Resposta da IA</label>
              <Textarea 
                value={newEntry.answer} 
                onChange={e => setNewEntry({...newEntry, answer: e.target.value})}
                placeholder="Para alterar uma reserva, o cliente deve seguir o procedimento..."
                rows={4}
                className="bg-slate-950/50 border-white/10 rounded-3xl text-white placeholder:text-slate-700 focus:border-indigo-500/50 leading-relaxed"
              />
            </div>
            <Button 
              className="w-full bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 py-7 rounded-2xl font-black text-sm uppercase tracking-widest shadow-[0_0_20px_rgba(99,102,241,0.3)] transition-all transform hover:scale-[1.01]" 
              onClick={() => createMutation.mutate(newEntry)}
              disabled={createMutation.isPending || !newEntry.question || !newEntry.answer}
            >
              {createMutation.isPending ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Save className="mr-2 h-5 w-5" />}
              Salvar Treinamento Agora
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="bg-slate-900/40 backdrop-blur-xl border-white/5 shadow-2xl rounded-3xl overflow-hidden">
        <CardHeader className="pb-8 border-b border-white/5">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <CardTitle className="text-xl font-bold text-white flex items-center gap-3 tracking-tight">
              <RefreshCw className="h-5 w-5 text-slate-300" />
              Base de Conhecimento Ativa
            </CardTitle>
            <div className="relative group w-full md:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 group-focus-within:text-cyan-400 transition-colors" />
              <Input
                placeholder="Pesquisar inteligência..."
                className="pl-10 bg-slate-950/40 border-white/10 rounded-2xl text-white focus:border-cyan-500/50 placeholder:text-slate-600"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2">
          <FilterChip active={categoryFilter === "all"} onClick={() => setCategoryFilter("all")} count={(entries || []).length}>Todas</FilterChip>
          {categories.map((cat) => (
            <FilterChip key={cat} active={categoryFilter === cat} onClick={() => setCategoryFilter(cat)}
              count={(entries || []).filter((e) => e.category === cat).length}>{cat}</FilterChip>
          ))}
          <span className="ml-auto"><SortSelect value={kbSort} onChange={setKbSort} options={[
            { value: "recent", label: "Atualização" }, { value: "category", label: "Categoria" },
          ]} /></span>
        </div>
        <CardContent className="p-0">
          {isError ? (
            <div className="p-4"><StatePanel kind="error" title="Base de conhecimento indisponível" detail="Fonte: GET /api/admin/knowledge-base." onRetry={() => refetch()} /></div>
          ) : isLoading ? (
            <div className="flex justify-center p-20">
              <Loader2 className="h-10 w-10 animate-spin text-indigo-500" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-950/20">
                  <TableRow className="hover:bg-transparent border-white/5">
                    <TableHead className="text-slate-400 font-bold py-5 px-6">CATEGORIA</TableHead>
                    <TableHead className="w-1/3 text-slate-400 font-bold py-5 px-6">GATILHO / TÓPICO</TableHead>
                    <TableHead className="w-1/3 text-slate-400 font-bold py-5 px-6">CONTEÚDO IA</TableHead>
                    <TableHead className="text-slate-400 font-bold py-5 px-6">ATUALIZAÇÃO</TableHead>
                    <TableHead className="text-right text-slate-400 font-bold py-5 px-6">AÇÕES</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="p-4">
                      <StatePanel kind="empty" title="Nenhuma entrada neste filtro" detail="Limpe a busca ou crie um novo conhecimento — a IA só responde com o que está aqui." />
                    </TableCell></TableRow>
                  ) : filtered.map((entry) => (
                    <TableRow key={entry.id} className="border-white/5 hover:bg-slate-800/20 transition-colors group">
                      <TableCell className="py-5 px-6">
                        <Badge className="bg-indigo-500/10 text-indigo-300 border-indigo-500/20 px-3 py-1 rounded-lg capitalize font-bold text-[10px] tracking-wider uppercase">
                          {entry.category}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-5 px-6 font-bold text-slate-200 group-hover:text-white transition-colors">{entry.question}</TableCell>
                      <TableCell className="py-4 px-4 text-sm text-slate-300 font-medium max-w-xs">
                        <button type="button" className="text-left" onClick={() => setExpandedId(expandedId === entry.id ? null : entry.id)} aria-expanded={expandedId === entry.id}>
                          <span className={expandedId === entry.id ? "" : "line-clamp-2"}>{entry.answer}</span>
                          <span className="mt-1 block text-[10px] font-black uppercase tracking-widest text-slate-400">{expandedId === entry.id ? "Recolher" : "Ver completo"}</span>
                        </button>
                      </TableCell>
                      <TableCell className="py-5 px-6 text-xs text-slate-500 font-bold">
                        {entry.updatedAt ? new Date(entry.updatedAt).toLocaleDateString("pt-BR") : "confirmar"}
                      </TableCell>
                      <TableCell className="py-5 px-6 text-right">
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="text-slate-600 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-all h-10 w-10"
                          onClick={() => deleteMutation.mutate(entry.id)}
                        >
                          <Trash2 className="h-[18px] w-[18px]" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

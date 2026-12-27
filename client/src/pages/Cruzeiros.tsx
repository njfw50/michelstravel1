import { motion } from "framer-motion";
import { useI18n } from "@/lib/i18n";
import { SEO } from "@/components/SEO";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { PhoneCall, Ship, Anchor, Moon, Sun, Crown } from "lucide-react";
import { buildWhatsAppHref, buildWhatsAppMessage } from "@/lib/contact";
import { Fase2PhotoFigure } from "@/components/Fase2Photo";
import { FASE2_PHOTOS } from "@/data/fase2Photos";
import CruiseSearchForm from "@/components/CruiseSearchForm";

// Fase 2 — /cruzeiros. Textos: Marcos (11/dez/2026), chaves fase2.cruzeiros.*.
// Fotos: Wikimedia Commons verificadas (ver client/src/data/fase2Photos.ts).
// A foto da piscina (pool-qm2) é do Queen Mary 2 (Cunard) — usada só como
// imagem genérica de vida a bordo, nunca como navio das companhias.

// Contraste (ordem do presidente 11/dez/2026): todo Card claro leva
// bg-white + text-slate-900 explícitos — sem isso o Card nasce azul
// (bg-card #0F2057 do tema antigo) com corpo slate-700 a 1,49:1.

const REGIONS = ["caribe", "mediterraneo", "europanorte", "americadosul"] as const;

const LINES = [
  { key: "msc", photo: "msc-divina" },
  { key: "royal", photo: "oasis" },
  { key: "carnival", photo: "mardi-gras" },
  { key: "norwegian", photo: "norwegian-gem-getaway" },
  { key: "costa", photo: "costa-deliziosa" },
] as const;

const CABINS = [
  { key: "interna", photo: null, icon: Moon, gradient: "from-indigo-950 to-slate-950" },
  { key: "externa", photo: null, icon: Sun, gradient: "from-amber-900 to-slate-950" },
  { key: "varanda", photo: "balcony-norwegian-dawn", icon: null, gradient: null },
  { key: "suite", photo: null, icon: Crown, gradient: "from-amber-800 to-slate-950" },
] as const;

const PORTS = ["Miami", "Fort Lauderdale", "Port Canaveral", "Nova York"];

export default function Cruzeiros() {
  const { t, language } = useI18n();

  const whatsAppHref = buildWhatsAppHref(
    buildWhatsAppMessage({
      language: (language || "pt") as any,
      topic: "Cruzeiros",
      details: [t("fase2.cruzeiros.cta.text")],
    })
  );

  const faqs = [1, 2, 3, 4].map((n) => ({
    q: t(`fase2.cruzeiros.faq.q${n}`),
    a: t(`fase2.cruzeiros.faq.a${n}`),
  }));

  return (
    <div className="mt-journey min-h-screen">
      <SEO
        title="Cruzeiros | Michels Travel"
        description={t("fase2.cruzeiros.hero.subtitle")}
        path="/cruzeiros"
        image={FASE2_PHOTOS["oasis"].src}
        imageAlt={t("fase2.photos.oasis.caption")}
      />

      {/* Hero */}
      <section className="relative pt-20 pb-24 overflow-hidden bg-slate-950 text-white">
        <div className="absolute inset-0">
          <img
            src={FASE2_PHOTOS["oasis"].src}
            alt={t("fase2.photos.oasis.caption")}
            className="w-full h-full object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />
        </div>
        <div className="container mx-auto px-4 relative z-10">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl">
            <Badge className="bg-amber-500 text-black px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest mb-6">
              <Ship className="h-3 w-3 mr-1" /> MSC · Royal Caribbean · Carnival · Norwegian · Costa
            </Badge>
            <h1 className="text-4xl md:text-6xl font-display font-black tracking-tighter leading-[0.95] mb-6">
              {t("fase2.cruzeiros.hero.title")}
            </h1>
            <p className="text-lg md:text-xl text-slate-200 font-medium leading-relaxed max-w-3xl mb-8">
              {t("fase2.cruzeiros.hero.subtitle")}
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="#buscar-cruzeiro">
                <Button className="rounded-[5px] bg-amber-500 text-black px-6 py-4 w-full sm:w-auto text-sm font-black uppercase tracking-widest hover:bg-amber-600 shadow-xl shadow-amber-500/20">
                  <Ship className="mr-2 h-5 w-5" /> {t("fase2.cruzeiros.cta.label")}
                </Button>
              </a>
            </div>
            <p className="mt-4 text-xs text-slate-300">
              <a href={FASE2_PHOTOS["oasis"].commons} target="_blank" rel="noreferrer" className="hover:text-white">
                {t("fase2.photos.oasis.credit")}
              </a>
            </p>
          </motion.div>
        </div>
      </section>

      {/* Formulário de busca de cruzeiro (17/dez/2026): fila assistida,
          busca pessoal no bastidor, cotação datada em tiers por e-mail. */}
      <section id="buscar-cruzeiro" className="bg-slate-50 py-14 scroll-mt-20">
        <div className="container mx-auto px-4 max-w-4xl">
          <CruiseSearchForm />
        </div>
      </section>

      {/* Maior navio do mundo — Icon of the Seas (ordem do presidente 11/dez/2026).
          Textos: Marcos (fase2.cruzeiros.largest.*). Foto verificada do
          Wikimedia Commons com crédito visível. Contraste: branco/slate-200/
          slate-300 sobre slate-950 e preto sobre âmbar — sem cinza sobre azul,
          sem coral sobre royal. */}
      <section className="bg-slate-950 text-white py-16">
        <div className="container mx-auto px-4">
          <div className="grid lg:grid-cols-2 gap-10 items-center">
            <div className="rounded-2xl overflow-hidden shadow-2xl">
              <Fase2PhotoFigure id="icon-of-the-seas" imgClassName="w-full h-72 md:h-96 object-cover" />
            </div>
            <div>
              <Badge className="bg-amber-500 text-black px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest mb-5">
                <Crown className="h-3 w-3 mr-1" /> {t("fase2.cruzeiros.largest.badge")}
              </Badge>
              <h2 className="text-3xl md:text-5xl font-display font-black tracking-tighter leading-[0.95] mb-5">
                {t("fase2.cruzeiros.largest.title")}
              </h2>
              <p className="text-slate-200 font-medium leading-relaxed text-lg mb-8">
                {t("fase2.cruzeiros.largest.text")}
              </p>
              <div className="grid grid-cols-2 gap-x-6 gap-y-6 mb-9">
                {(["gt", "length", "cabins", "guests"] as const).map((stat) => (
                  <div key={stat} className="border-t border-slate-700 pt-3">
                    <div className="text-3xl md:text-4xl font-display font-black tracking-tight text-white">
                      {t(`fase2.cruzeiros.largest.stats.${stat}.value`)}
                    </div>
                    <div className="text-sm text-slate-300 font-medium leading-snug mt-1">
                      {t(`fase2.cruzeiros.largest.stats.${stat}.label`)}
                    </div>
                  </div>
                ))}
              </div>
              <a href={whatsAppHref} target="_blank" rel="noreferrer">
                <Button className="rounded-[5px] bg-amber-500 text-black px-6 py-4 w-full sm:w-auto text-sm font-black uppercase tracking-widest hover:bg-amber-600 shadow-xl shadow-amber-500/20">
                  {t("fase2.cruzeiros.cta.label")} <PhoneCall className="ml-2 h-5 w-5" />
                </Button>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Regiões */}
      <section className="container mx-auto px-4 py-16">
        <h2 className="text-3xl md:text-4xl font-display font-black tracking-tight mb-10">
          {t("fase2.cruzeiros.regions.title")}
        </h2>
        <div className="grid md:grid-cols-2 gap-6">
          {REGIONS.map((region) => (
            <Card key={region} className="bg-white text-slate-900">
              <CardContent className="pt-6">
                <h3 className="text-xl font-bold mb-2 flex items-center gap-2">
                  <Anchor className="h-5 w-5 text-amber-600 shrink-0" />
                  {t(`fase2.cruzeiros.regions.${region}.title`)}
                </h3>
                <p className="text-slate-700 leading-relaxed text-[15px]">
                  {t(`fase2.cruzeiros.regions.${region}.text`)}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Companhias */}
      <section className="bg-slate-50 py-16">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl md:text-4xl font-display font-black tracking-tight mb-10">
            {t("fase2.cruzeiros.lines.title")}
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 [&>*]:min-w-0">
            {LINES.map((line, lineIndex) => (
              <Card key={line.key} className={`overflow-hidden flex flex-col bg-white text-slate-900 ${LINES.length % 2 === 1 && lineIndex === LINES.length - 1 ? "md:col-span-2 lg:col-span-1" : ""}`}>
                <Fase2PhotoFigure id={line.photo} imgClassName="w-full h-56 object-cover" />
                <CardContent className="pt-5 flex-1">
                  <h3 className="text-xl font-bold mb-2">
                    {t(`fase2.cruzeiros.lines.${line.key}.name`)}
                  </h3>
                  <p className="text-slate-700 leading-relaxed text-[15px]">
                    {t(`fase2.cruzeiros.lines.${line.key}.text`)}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Incluído a bordo */}
      <section className="container mx-auto px-4 py-16">
        <div className="grid md:grid-cols-2 gap-8 items-stretch">
          <Card className="overflow-hidden flex flex-col bg-white text-slate-900">
            <Fase2PhotoFigure id="pool-qm2" className="flex-1 flex flex-col" imgClassName="w-full flex-1 min-h-64 object-cover" />
          </Card>
          <Card className="border-slate-900 bg-slate-950 text-white">
            <CardContent className="pt-8 pb-8">
              <h2 className="text-2xl md:text-3xl font-display font-black tracking-tight mb-4">
                {t("fase2.cruzeiros.included.title")}
              </h2>
              <p className="text-slate-300 leading-relaxed text-lg">
                {t("fase2.cruzeiros.included.text")}
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Cabines */}
      <section className="bg-slate-50 py-16">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl md:text-4xl font-display font-black tracking-tight mb-10">
            {t("fase2.cruzeiros.cabins.title")}
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {CABINS.map((cabin) => {
              const CabinIcon = cabin.icon;
              return (
              <Card key={cabin.key} className="overflow-hidden flex flex-col bg-white text-slate-900">
                {cabin.photo ? (
                  <Fase2PhotoFigure id={cabin.photo} imgClassName="w-full h-52 object-cover" />
                ) : (
                  <div className={`w-full h-52 bg-gradient-to-br ${cabin.gradient ?? "from-slate-800 to-slate-950"} flex items-center justify-center text-white`}>
                    {CabinIcon && <CabinIcon className="h-10 w-10 text-amber-500" />}
                  </div>
                )}
                <CardContent className="pt-5 flex-1">
                  <h3 className="text-lg font-bold mb-2">
                    {t(`fase2.cruzeiros.cabins.${cabin.key}.title`)}
                  </h3>
                  <p className="text-slate-700 leading-relaxed text-[15px]">
                    {t(`fase2.cruzeiros.cabins.${cabin.key}.text`)}
                  </p>
                </CardContent>
              </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Portos de embarque */}
      <section className="container mx-auto px-4 py-16">
        <div className="grid md:grid-cols-2 gap-8 items-stretch">
          <Card className="overflow-hidden flex flex-col bg-white text-slate-900">
            <Fase2PhotoFigure id="nassau" className="flex-1 flex flex-col" imgClassName="w-full flex-1 min-h-64 object-cover" />
          </Card>
          <div>
            <h2 className="text-3xl font-display font-black tracking-tight mb-4">
              {t("fase2.cruzeiros.ports.title")}
            </h2>
            <div className="flex flex-wrap gap-2 mb-4">
              {PORTS.map((port) => (
                <Badge key={port} variant="secondary" className="px-3 py-1.5 text-sm font-semibold">
                  {port}
                </Badge>
              ))}
            </div>
            <p className="text-slate-700 leading-relaxed text-lg">
              {t("fase2.cruzeiros.ports.text")}
            </p>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="container mx-auto px-4 pb-16">
        <h2 className="text-3xl font-display font-black tracking-tight mb-6">FAQ</h2>
        <Accordion type="single" collapsible className="w-full max-w-4xl">
          {faqs.map((faq, i) => (
            <AccordionItem key={i} value={`faq-${i}`}>
              <AccordionTrigger className="text-left text-lg font-semibold">{faq.q}</AccordionTrigger>
              <AccordionContent className="text-slate-700 leading-relaxed text-[15px]">
                {faq.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* CTA */}
      <section className="mt-cta-section py-14">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl md:text-4xl font-display font-black tracking-tight text-black mb-3">
            {t("fase2.cruzeiros.cta.title")}
          </h2>
          <p className="text-black/80 text-lg font-medium max-w-2xl mx-auto mb-8">
            {t("fase2.cruzeiros.cta.text")}
          </p>
          <a href={whatsAppHref} target="_blank" rel="noreferrer">
            <Button className="rounded-[5px] bg-black text-white px-8 py-4 text-sm font-black uppercase tracking-widest hover:bg-slate-900 shadow-xl">
              {t("fase2.cruzeiros.cta.label")} <PhoneCall className="ml-2 h-5 w-5" />
            </Button>
          </a>
        </div>
      </section>
    </div>
  );
}

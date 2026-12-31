/* /pacotes — ordem do presidente 30/dez/2026 22:44 EST: pacotes fora do ar
   por enquanto, mesma mensagem de hotéis. Voo é a base; pacote é adicional
   e não trava voo. Sem preço, cartão ou fornecedor nesta página. */
import { Package } from "lucide-react";
import { SEO } from "@/components/SEO";
import { useI18n } from "@/lib/i18n";
const NAVY = "#0B1F3A";
export default function Packages() {
  const { t } = useI18n();
  return (
    <main className="mt-journey w-full">
      <SEO title={t("comingSoon.packagesTitle")} description={t("comingSoon.headline")} />
      <header className="relative overflow-hidden" style={{ background: NAVY }}>
        <img src="/images/hero-jet-sunset.jpg" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-35" />
        <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${NAVY} 30%, transparent 85%)` }} />
        <div className="relative mx-auto w-full max-w-6xl px-3 py-10 sm:px-4 sm:py-14">
          <div className="flex items-center gap-2">
            <Package className="h-6 w-6 text-white" aria-hidden />
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">{t("comingSoon.packagesTitle")}</h1>
          </div>
          <p className="mt-4 max-w-xl text-lg font-bold leading-snug text-white">{t("comingSoon.headline")}</p>
          <p className="mt-2 max-w-xl text-sm leading-snug text-white/85">{t("comingSoon.body")}</p>
          <a href="https://wa.me/18623501161" className="mt-5 inline-block rounded-[5px] bg-white px-4 py-2 text-sm font-black text-[#0B1F3A]">{t("comingSoon.cta")}</a>
        </div>
      </header>
    </main>
  );
}

/* Enfeite natalino tradicional — Santa Semana do Natal (ordem do
   presidente 18/dez/2026 21:25 EST): guirlanda verde, laços
   vermelhos, luzes douradas, estrela, sinos e neve leve ao redor
   do site. CSS/SVG puro, pointer-events none (nunca cobre botão),
   prefers-reduced-motion respeitado. Remover depois da Santa
   Semana: apagar este componente e a linha no Layout. */
const LIGHTS = ["#FFD166", "#E63946", "#FFF3D6", "#2A9D8F", "#FFD166", "#E63946"];
const SNOW = Array.from({ length: 36 }, (_, i) => ({
  left: (i * 97) % 100,
  size: 3 + (i % 4),
  delay: (i % 12) * 1.3,
  dur: 11 + (i % 7) * 2,
  op: 0.35 + (i % 5) * 0.12,
}));

function Garland({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 1200 46" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0,4 Q150,44 300,8 T600,8 T900,8 T1200,4" fill="none" stroke="#14532D" strokeWidth="9" strokeLinecap="round" />
      <path d="M0,4 Q150,44 300,8 T600,8 T900,8 T1200,4" fill="none" stroke="#1E7A3C" strokeWidth="4" strokeLinecap="round" strokeDasharray="3 7" />
      {Array.from({ length: 25 }, (_, i) => {
        const x = 24 + i * 48;
        const y = 14 + Math.sin(i * 1.25) * 9;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r="4.5" fill={LIGHTS[i % LIGHTS.length]} className="mt-xmas-light" style={{ animationDelay: `${(i % 6) * 0.35}s` }} />
            {i % 4 === 1 && <circle cx={x + 14} cy={y + 5} r="3.4" fill="#C1272D" />}
            {i % 4 === 3 && <circle cx={x + 14} cy={y + 5} r="3" fill="#E8B65D" />}
          </g>
        );
      })}
      {[150, 450, 750, 1050].map((x) => (
        <g key={x} transform={`translate(${x},26)`}>
          <path d="M0,0 L-16,-9 L-13,8 Z M0,0 L16,-9 L13,8 Z" fill="#C1272D" />
          <circle r="4.5" fill="#8E1B22" />
          <path d="M-3,4 L-7,16 M3,4 L7,16" stroke="#C1272D" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      ))}
      <g transform="translate(600,30)">
        <path d="M0,-13 L3.2,-4 L12,-4 L5,2 L7.5,11 L0,5.5 L-7.5,11 L-5,2 L-12,-4 L-3.2,-4 Z" fill="#FFD166" stroke="#E8B65D" strokeWidth="1" />
      </g>
      {[300, 900].map((x) => (
        <g key={x} transform={`translate(${x},30)`}>
          <path d="M-7,6 Q-7,-6 0,-8 Q7,-6 7,6 L9,10 L-9,10 Z" fill="#E8B65D" />
          <circle cy="13" r="3" fill="#C1272D" />
        </g>
      ))}
    </svg>
  );
}

export function ChristmasBorder() {
  return (
    <div className="mt-xmas pointer-events-none fixed inset-0 z-[35]" aria-hidden="true">
      <style>{`
        .mt-xmas-light{animation:mtXmasTwinkle 1.8s ease-in-out infinite alternate}
        @keyframes mtXmasTwinkle{from{opacity:.55}to{opacity:1}}
        .mt-xmas-snow{position:absolute;top:-4vh;border-radius:9999px;background:#fff;animation:mtXmasFall linear infinite}
        @keyframes mtXmasFall{to{transform:translateY(112vh) translateX(2.5vw)}}
        @media (max-width: 639px){
          /* Parecer Léo 21/dez/2026: no celular a guirlanda é
             moldura discreta atrás de cabeçalho (z-40), barra
             inferior (z-50) e MIA (z-80), nunca disputa leitura
             com logo, menu ou contato rápido. */
          .mt-xmas-garland{height:24px;opacity:.52}
          .mt-xmas-side{width:3px;opacity:.5}
          .mt-xmas-bottom{height:3px;opacity:.45}
          .mt-xmas-snow{opacity:.22}
        }
        @media (prefers-reduced-motion: reduce){
          .mt-xmas-light,.mt-xmas-snow{animation:none}
          .mt-xmas-snow{display:none}
        }
      `}</style>
      <Garland className="mt-xmas-garland absolute left-0 top-0 h-[34px] w-full sm:h-[42px]" />
      <div className="mt-xmas-side absolute inset-y-0 left-0 w-[7px] bg-[repeating-linear-gradient(180deg,#14532D_0_14px,#C1272D_14px_20px,#FFD166_20px_24px,#1E7A3C_24px_38px)] opacity-90" />
      <div className="mt-xmas-side absolute inset-y-0 right-0 w-[7px] bg-[repeating-linear-gradient(180deg,#14532D_0_14px,#C1272D_14px_20px,#FFD166_20px_24px,#1E7A3C_24px_38px)] opacity-90" />
      <div className="mt-xmas-bottom absolute bottom-0 left-0 h-[7px] w-full bg-[repeating-linear-gradient(90deg,#14532D_0_14px,#C1272D_14px_20px,#FFD166_20px_24px,#1E7A3C_24px_38px)] opacity-90" />
      {SNOW.map((s, i) => (
        <span
          key={i}
          className="mt-xmas-snow"
          style={{
            left: `${s.left}%`,
            width: s.size,
            height: s.size,
            opacity: s.op,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.dur}s`,
          }}
        />
      ))}
    </div>
  );
}

// Fotos verificadas — Wikimedia Commons (Fase 2: /universal e /cruzeiros)
// Todas as licenças foram reconfirmadas na API do Commons em 11/dez/2026
// (extmetadata LicenseShortName). Legendas e créditos vivem nos locales
// em fase2.photos.<id>.caption / .credit. Aventura e Cabana Bay NÃO têm
// foto verificada — os cartões ficam sem foto, sem inventar imagem.
import portofinoImg from "@/assets/images/universal/portofino.jpg";
import hardRockImg from "@/assets/images/universal/hard-rock.jpg";
import royalPacificImg from "@/assets/images/universal/royal-pacific.jpg";
import sapphireFallsImg from "@/assets/images/universal/sapphire-falls.jpg";
import endlessSummerImg from "@/assets/images/universal/endless-summer-panorama.jpg";
import heroGlobeImg from "@/assets/images/universal/hero-globe.jpg";
import usfGatewayImg from "@/assets/images/universal/usf-gateway.jpg";
import ioaLighthouseImg from "@/assets/images/universal/ioa-lighthouse.jpg";
import hogsmeadeImg from "@/assets/images/universal/hogsmeade.jpg";
import hogwartsImg from "@/assets/images/universal/hogwarts.jpg";
import velocicoasterImg from "@/assets/images/universal/velocicoaster.jpg";
import hulkImg from "@/assets/images/universal/hulk.jpg";
import volcanoBayImg from "@/assets/images/universal/volcano-bay.jpg";
import celestialParkImg from "@/assets/images/universal/celestial-park.jpg";
import epicEntranceImg from "@/assets/images/universal/epic-entrance.jpg";
import superNintendoWorldImg from "@/assets/images/universal/super-nintendo-world.jpg";
import diagonAlleyImg from "@/assets/images/universal/diagon-alley.jpg";
import citywalkImg from "@/assets/images/universal/citywalk.jpg";
import mscDivinaImg from "@/assets/images/cruzeiros/msc-divina.jpg";
import oasisImg from "@/assets/images/cruzeiros/oasis.jpg";
import mardiGrasImg from "@/assets/images/cruzeiros/mardi-gras.jpg";
import norwegianGemGetawayImg from "@/assets/images/cruzeiros/norwegian-gem-getaway.jpg";
import costaDeliziosaImg from "@/assets/images/cruzeiros/costa-deliziosa.jpg";
import poolQm2Img from "@/assets/images/cruzeiros/pool-qm2.jpg";
import balconyNorwegianDawnImg from "@/assets/images/cruzeiros/balcony-norwegian-dawn.jpg";
import nassauImg from "@/assets/images/cruzeiros/nassau.jpg";
import iconOfTheSeasImg from "@/assets/images/cruzeiros/icon-of-the-seas.jpg";

export interface Fase2Photo {
  src: string;
  commons: string;
  license: string;
}

export const FASE2_PHOTOS: Record<string, Fase2Photo> = {
  "portofino": { src: portofinoImg, commons: "https://commons.wikimedia.org/wiki/File:Portofino_Bay_Hotel.JPG", license: "CC BY-SA 4.0" },
  "hard-rock": { src: hardRockImg, commons: "https://commons.wikimedia.org/wiki/File:Hard_Rock_Hotel_Orlando.jpg", license: "CC BY-SA 2.0" },
  "royal-pacific": { src: royalPacificImg, commons: "https://commons.wikimedia.org/wiki/File:Loews_Royal_Pacific_Resort_06.jpg", license: "CC BY-SA 4.0" },
  "sapphire-falls": { src: sapphireFallsImg, commons: "https://commons.wikimedia.org/wiki/File:Loews_Sapphire_Falls_Resort_04.jpg", license: "CC BY-SA 4.0" },
  "endless-summer": { src: endlessSummerImg, commons: "https://commons.wikimedia.org/wiki/File:Universal%27s_Endless_Summer_Resorts_panorama.png", license: "CC0" },
  "hero-globe": { src: heroGlobeImg, commons: "https://commons.wikimedia.org/wiki/File:Universal_Orlando_Resort.jpg", license: "CC BY 4.0" },
  "usf-gateway": { src: usfGatewayImg, commons: "https://commons.wikimedia.org/wiki/File:Universal_Orlando_Gateway_(cropped).jpg", license: "CC BY 3.0" },
  "ioa-lighthouse": { src: ioaLighthouseImg, commons: "https://commons.wikimedia.org/wiki/File:IoA_Lighthouse_2024.jpg", license: "CC BY-SA 4.0" },
  "hogsmeade": { src: hogsmeadeImg, commons: "https://commons.wikimedia.org/wiki/File:Wizarding_World_of_Harry_Potter_-_Hogsmeade_in_the_rain_(5013546875).jpg", license: "CC BY 2.0" },
  "hogwarts": { src: hogwartsImg, commons: "https://commons.wikimedia.org/wiki/File:Wizarding_World_of_Harry_Potter_-_entrance_to_Hogwarts_(5014154340).jpg", license: "CC BY 2.0" },
  "velocicoaster": { src: velocicoasterImg, commons: "https://commons.wikimedia.org/wiki/File:Islands_of_Adventure_Orlando_(51149417278)_(cropped).jpg", license: "CC BY-SA 2.0" },
  "hulk": { src: hulkImg, commons: "https://commons.wikimedia.org/wiki/File:The_Hulk_Coaster_(5143123646).jpg", license: "CC BY 2.0" },
  "volcano-bay": { src: volcanoBayImg, commons: "https://commons.wikimedia.org/wiki/File:Volcano_Bay_(36829605694).jpg", license: "CC BY 2.0" },
  "celestial-park": { src: celestialParkImg, commons: "https://commons.wikimedia.org/wiki/File:Celestial_Park.jpg", license: "CC0" },
  "epic-entrance": { src: epicEntranceImg, commons: "https://commons.wikimedia.org/wiki/File:UEU_Entrance.jpg", license: "Domínio público" },
  "super-nintendo-world": { src: superNintendoWorldImg, commons: "https://commons.wikimedia.org/wiki/File:Super_Nintendo_World_(Universal_Epic_Universe)_1.jpg", license: "CC BY 4.0" },
  "diagon-alley": { src: diagonAlleyImg, commons: "https://commons.wikimedia.org/wiki/File:Diagon_Alley_(29464712928).jpg", license: "CC BY 2.0" },
  "citywalk": { src: citywalkImg, commons: "https://commons.wikimedia.org/wiki/File:CityWalk.JPG", license: "CC BY-SA 4.0" },
  "msc-divina": { src: mscDivinaImg, commons: "https://commons.wikimedia.org/wiki/File:MS_MSC_Divina,_Port_Canaveral,_Florida.jpg", license: "CC BY-SA 4.0" },
  "oasis": { src: oasisImg, commons: "https://commons.wikimedia.org/wiki/File:Oasis_of_the_Seas_Jan_26_2020.jpg", license: "CC BY-SA 4.0" },
  "mardi-gras": { src: mardiGrasImg, commons: "https://commons.wikimedia.org/wiki/File:Mardi_Gras_ship_22-12-2020_front_view.jpg", license: "CC BY-SA 2.0" },
  "norwegian-gem-getaway": { src: norwegianGemGetawayImg, commons: "https://commons.wikimedia.org/wiki/File:Norwegian_gem_getaway_Basseterre20251207_1.jpg", license: "CC BY 4.0" },
  "costa-deliziosa": { src: costaDeliziosaImg, commons: "https://commons.wikimedia.org/wiki/File:Costa_Deliziosa_IMO_9398917_P_Split_08-10-2023_(1).jpg", license: "CC BY 3.0" },
  "pool-qm2": { src: poolQm2Img, commons: "https://commons.wikimedia.org/wiki/File:Swimming_pool_on_the_Queen_Mary_2.jpg", license: "CC BY 2.0" },
  "balcony-norwegian-dawn": { src: balconyNorwegianDawnImg, commons: "https://commons.wikimedia.org/wiki/File:Norwegian_Dawn_19.JPG", license: "CC BY-SA 3.0" },
  "nassau": { src: nassauImg, commons: "https://commons.wikimedia.org/wiki/File:Carnival_Dream,_MSC_Magnifica,_%26_MSC_Meraviglia,_as_seen_from_Nassau_Cruise_Terminal,_Bahamas_(March_14,_2024).jpg", license: "CC BY-SA 4.0" },
  // Icon of the Seas ao norte de Porto Rico (13/jan/2025), recorte do
  // original de Corey Seeman — licença reconfirmada na API do Commons
  // (extmetadata LicenseShortName) em 11/dez/2026.
  "icon-of-the-seas": { src: iconOfTheSeasImg, commons: "https://commons.wikimedia.org/wiki/File:Icon_of_the_Seas_Puerto_Rico_2025_(cropped).jpg", license: "CC BY-SA 4.0" },
};

# Binarios ausentes na branch do preview — placeholder temporario (27/dez/2026)

Build #11207918 (commit 774276e, lote unificacao) falhou: ENOENT
client/src/assets/images/universal/portofino.jpg. Causa: conector GitHub
so envia texto; binarios nao sobem sem Codespace (parado por billing).

## Correcao aplicada
27 imports em client/src/data/fase2Photos.ts (18 Universal + 9 Cruzeiros)
apontam temporariamente para client/src/assets/images/placeholder-foto.svg
(texto, "Foto em restauracao"). Creditos/licencas Commons mantidos.
Build local provado sem os .jpg presentes: npm run build OK 27/dez.

## Restaurar quando os binarios subirem (Codespace, aprovacao do Michel)
1. Subir os 27 .jpg de client/src/assets/images/universal/ e cruzeiros/
   (presentes no repo local mt-unificacao-20261227) + os 17 binarios de
   ~/workspace/user/michels-travel/gate1-binarios/ (logo-3d-2027.png,
   hero-jet-sunset.jpg, favicons, capas de blog 25-26/dez).
2. Reverter os 27 imports em fase2Photos.ts para os caminhos .jpg
   originais (git show 3e81c08:client/src/data/fase2Photos.ts).
3. Apagar placeholder-foto.svg e este documento no mesmo lote.

## Nao quebra build, mas falta na tela ate restaurar
client/public/logo-3d-2027.png (logo oficial — NUNCA redesenhar; sem
arte substituta), images/hero-jet-sunset.jpg, favicons, capas de blog,
images/pacotes/*.jpg, og-cover. Referencias por URL retornam 404 ate
os binarios subirem.

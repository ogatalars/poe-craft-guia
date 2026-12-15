# PoE Craft Guia — design

## Intenção

Projeto pessoal do Felipe (GitHub `ogatalars`, GitHub Pages). Um guia de craft para Path of Exile 1 e 2:
a pessoa escolhe a base que tem (ex.: um montante no PoE 2, um anel, a armadura que já usa), escolhe os
mods que quer naquela base (vida, dano em área, as 3 resistências…) e recebe uma **receita em passos**
dizendo qual item de craft usar em cada passo e qual a chance de dar certo.

## Objetivos

- Duas abas: **PoE 1** (busca de base em português e inglês) e **PoE 2** (só inglês).
- As opções de mod mudam conforme a base: só aparece o que pode cair naquela base e naquele item level.
- Atalhos de objetivo ("dano máximo", "vida máxima", "3 resistências") que marcam os mods certos para o
  tipo de item; e escolha livre, mod a mod.
- Receita em passos com a chance de cada passo e a média de tentativas.
- Site estático com cara de Path of Exile; os dados são regenerados sempre que o script de build roda.

## Não-objetivos

- Simulador completo que procura o caminho mais barato (como o Craft of Exile).
- Preço em chaos/divine de cada receita (exigiria API de mercado).
- Truques avançados: metamod, recombinador, Harvest, Eldritch, omens do PoE 2, influências, Veiled mods.
- Mods de PoE 2 em português.

## Anti-objetivos

- Usar arte, logo ou fonte oficial da GGG. O visual "lembra" PoE (escuro, dourado, tooltip de item com
  borda), mas sem copiar os assets.
- Receita que promete algo impossível: se um mod não pode cair na base, ele não aparece; se a combinação
  passa do limite de 3 prefixos e 3 sufixos, o site avisa e não gera receita.

## Restrições

- Fonte dos dados: RePoE (`repoe-fork.github.io`, e `/poe2/` para o PoE 2). Nomes PT-BR só existem
  para o PoE 1 (`/Portuguese/base_items.min.json`).
- O PoE 2 não tem tabela de essências nos dados: o mapeamento essência → mod é uma tabela escrita à mão
  (12 famílias: Body → vida, Flames → fogo etc.) e precisa ser revista a cada liga.
- Sem servidor: tudo roda no navegador. Mods de cada jogo, já filtrados, somam ~1–2 MB de JSON; o build
  quebra por classe de item para o navegador baixar só o que precisa.

## Abordagens consideradas

- **A. Motor de regras sobre os dados (escolhida pelo Felipe).** Regras de craft conhecidas aplicadas aos
  mods escolhidos; as chances vêm dos pesos dos mods. Cobre qualquer base e se atualiza sozinho.
- B. Receitas escritas à mão por tipo de item: mais "de veterano", mas fica velha a cada patch e cobre pouco.
- C. Simulador completo: mais preciso, porém um projeto de meses.

## Como funciona

**Build (`build.py`, Python só com biblioteca padrão):** baixa os JSON do RePoE, filtra os mods que
podem cair em item (prefixo/sufixo, `domain=item`, algum peso > 0), junta bases (com nome PT no PoE 1),
essências, fósseis e crafts de bancada, e grava `site/data/<jogo>/<classe>.json`. Um GitHub Action roda
o build manualmente (`workflow_dispatch`) e toda semana, e publica no Pages.

**Na página:**
1. Aba do jogo → busca da base (PT ou EN no PoE 1) → item level (padrão: 86 no PoE 1, 82 no PoE 2).
2. Lista dos mods possíveis naquela base, agrupados por efeito ("+# to maximum Life"), mostrando o
   melhor tier possível naquele item level. Atalhos marcam grupos por tag (damage/attack/critical/speed,
   life, resistance).
3. Receita gerada pelas regras:
   - **PoE 1:** se uma essência garante um dos mods escolhidos naquela classe → começar com ela (o mod
     mais raro primeiro). Senão, se fósseis aumentam as tags dos mods → combinação de até 4 fósseis.
     Senão, para 1–2 mods → Alteração + Aumento + Régio; caso contrário, Chaos. O mod que falta e
     existe na bancada → último passo na bancada.
   - **PoE 2:** Transmutação + Aumento (item mágico com os mods mais difíceis) → essência que garante um
     mod (mágico → raro) ou Régio → Exaltadas para os que faltam, com a chance de cada slam.
4. A chance de cada passo vem de uma simulação no navegador (alguns milhares de rolagens com os pesos
   reais, respeitando 3 prefixos / 3 sufixos e um mod por grupo). Mostra "chance por tentativa" e
   "média de tentativas".

## Decidido pelo Felipe

- Receita em passos (não lista por mod).
- Abordagem A.
- PoE 1 em PT e EN; PoE 2 só em EN; abas separadas.

## Deixado para quem constrói (decisões minhas, corrigíveis)

- Nome do repositório: `ogatalars/poe-craft-guia`, público (Pages grátis exige público na conta free).
- HTML + CSS + JavaScript puro, sem framework e sem dependência.
- Fonte "Cinzel" (Google Fonts) no lugar da Fontin do jogo.
- Atualização: semanal + manual.

# Guia de Craft — Path of Exile 1 e 2

Site estático: você escolhe a base do item, marca os mods que quer, e ele monta uma receita em passos
(essência, fósseis, Chaos, Alteração + Regal, bancada; no PoE 2, Transmutação → Essência/Regal → Exaltadas),
com a chance de cada passo calculada por simulação sobre os pesos reais dos mods.

- PoE 1: busca de base em português e inglês. PoE 2: inglês.
- Dados: [RePoE](https://github.com/repoe-fork/repoe-fork), baixados por `build.py`.
- A tabela de essências do PoE 2 é manual (`POE2_ESSENCES` em `build.py`): revise a cada liga.

## Rodar localmente

```sh
python3 build.py                     # baixa os dados para site/data/
python3 -m http.server -d site 8000  # abre em http://localhost:8000
```

## Testes

```sh
python3 -m unittest discover -s tests && node --test tests/engine.test.mjs
```

## Atualização

O GitHub Action `.github/workflows/pages.yml` baixa os dados, roda os testes e publica no GitHub Pages
a cada push, toda segunda-feira e quando você clica em "Run workflow" na aba Actions.

Projeto de fã, sem relação com a Grinding Gear Games.

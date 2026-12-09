# Viabilidade

Sistema interno de estudo de viabilidade de incorporação imobiliária. Esta primeira etapa é o **motor de cálculo**:
uma função pura que recebe o estudo (JSON) e devolve fluxo mensal, DRE, indicadores, ressalvas e conclusão.

```bash
npm install
npm test          # golden tests contra a planilha + testes do motor
npm run typecheck
```

## Princípios

- **Motor puro e determinístico** (`src/motor/calcular.ts`): sem tela, sem banco. Cada resultado registra `versaoMotor`.
- **Caixa primeiro**: toda receita e despesa é um vetor mensal; a DRE é a soma dos vetores. A ressalva
  `INVARIANTE_DRE_CAIXA` garante que lucro = caixa acumulado.
- **Distribuições não são normalizadas em silêncio**: se não somam 100%, geram ressalva impeditiva.
- **Conclusão com critérios múltiplos**: ressalvas impeditivas, TMA > 0, VPL ≥ 0, MIRR ≥ TMA, margem mínima e
  exposição aceitável (opcionais em `criterios`).

## Estrutura

| Arquivo | Conteúdo |
|---|---|
| `src/motor/tipos.ts` | Esquema do estudo (versão 1) |
| `src/motor/produto.ts` | Mix e VGV, terreno e permutas, obra (área equivalente, curvas linear/S/manual) |
| `src/motor/vendas.ts` | Vendas por coorte, plano de pagamento, personalizadas, distrato |
| `src/motor/indicadores.ts` | VPL, TIR, MIRR, payback |
| `src/motor/calcular.ts` | Orquestração, financiamento, investidores, DRE, ressalvas, conclusão |
| `test/fixtures/` | Estudo-exemplo da planilha rv03 e valores extraídos dela (`scripts/extrair_golden.py`) |

## Validação contra a planilha rv03

O golden test confere mês a mês, nos 80 meses, terreno, obra, taxa adm, manutenção, sinal, mensais, anuais,
repasse, receita, marketing, comissão, impostos, taxa de incorporação, financiamento e juros, além da DRE completa
(lucro R$ 7.363.663,70), exposição máxima e payback.

Divergências conhecidas da planilha, tratadas no motor:

| Código | Planilha | Motor |
|---|---|---|
| P11 | Coortes vendidas depois do fim da obra perdem as mensais; o repasse cai sempre em fim da obra + N | O não alocado vai ao repasse em max(mês do repasse, mês da venda) |
| P12 | Semestrais e anuais contadas a partir do mês 1 do fluxo (menos parcelas) | Regra `PRAZO_RESTANTE` por padrão; `LEGADO_PLANILHA` disponível para comparar |
| P13 | Distrato lançado como despesa de caixa (venda líquida × % distrato) e fora da DRE | Distrato reduz a venda; custo adicional só via `custoDistratoPct`, e entra na DRE |

Os erros P1 a P10 estão no documento de levantamento.

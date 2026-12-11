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
| `src/motor/calcular.ts` | Orquestração, DRE, ressalvas, conclusão |
| `src/motor/despesas.ts`, `financiamento.ts`, `sensibilidade.ts` | Marketing, comissões, taxa de incorporação; banco e investidores; matriz preço × custo |
| `src/importar/eveV3.ts` | Importador do formato do sistema EVE v3 (só o que já foi conferido; o resto gera erro) |
| `test/fixtures/` | Estudo-exemplo da planilha rv03 e valores extraídos dela (`scripts/extrair_golden.py`); estudo ÍCONE do sistema EVE v3 e o resultado do sistema |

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

## Paridade com o sistema EVE v3 (estudo ÍCONE)

`test/paridade-icone.test.ts` importa o estudo ÍCONE no formato do sistema e confere, nos 70 meses, com tolerância de
1 centavo: receita, terreno, obra (curva + projetos parcelados fora da curva), marketing, comissões (parcial e VSO),
impostos, taxa de administração, manutenção, taxa de incorporação por verbas, aportes e devoluções de investidores e
as exposições operacional e total. Também batem VPL (R$ 2.054.832,24), TIR (36,45% a.m.), MIRR (0,14% a.m.),
exposição máxima (−R$ 9.976.767,01) e payback (mês 70).

O lucro é a única diferença, e é do sistema, não do motor: a DRE do sistema usa valores que não são os do caixa em
três linhas. Nosso lucro é o caixa acumulado (R$ 1.828.832,24); o do sistema é R$ 1.549.724,61.

| Linha | DRE do sistema | Caixa do sistema (= nosso) | Efeito no lucro |
|---|---|---|---|
| Marketing | 4% × VGV líquido = 1.396.796,00 | distribuição soma 63% = 879.981,48 | −516.814,52 |
| Taxa de administração | 4% × obra = 999.268,06 | cronograma manual = 891.938,11 | −107.329,95 |
| Taxa de incorporação | 4,85% × VGV líquido = 1.693.615,15 | verbas lançadas = 2.038.652,00 | +345.036,85 |

O motor sinaliza as duas primeiras causas como ressalvas impeditivas (`MKT_DISTRIBUICAO`, `TAXA_INCORP_ESTOURO`).

Regras do plano de pagamento do sistema, reproduzidas com campos opcionais do `PlanoPagamento` (`nParcelas`,
`limite`, `carenciaMeses`, `baloes`, `repasseParcelas`, `trimestraisPct`): parcelas fixas de pct/n; mensais a partir
do mês seguinte à venda; trimestrais, semestrais e anuais em k−1+período; com limite FIM_OBRA as parcelas que passariam
da entrega não são lançadas e o valor delas vai para o repasse; plano acima de 100% é reescalado.

Ainda não conferido contra o sistema (o importador recusa): financiamento à produção, aquisição por compra ou mista,
permuta financeira, cronogramas próprios do terreno, ato, amortização PRICE/SAC, repasse associativo, comissão por plano.
Diferença conhecida não exercitada pelo ÍCONE: em venda feita depois da entrega, o sistema põe o repasse em
max(fim da obra, venda) + N; o motor, em max(fim da obra + N, venda).

## Motor 0.7: recursos opcionais

Todos os campos abaixo são opcionais. Sem eles, o motor calcula exatamente como antes (os testes de paridade com a
planilha e com o ÍCONE não mudaram). Testes em `test/melhorias.test.ts`.

| Recurso | Entrada (`Estudo`) | Saída (`Resultado`) |
|---|---|---|
| Correção monetária | `indexacao = { ativa, indices: { INCC: { nome, taxaAa } }, receita?: { ativa, indice, mesInicio?, reajustarTabela?, posChaves?: { indice?, jurosAa? } }, obra?: { ativa, indice, mesInicio? } }` | `fluxo.correcaoReceita`, `fluxo.correcaoObra` (já somadas em `receita` e `obra`), `indexacao = { receitaExtra, receitaExtraTabela, receitaExtraSaldo, obraExtra, manutencaoExtra, taxaAdmExtra, impostosExtra, efeitoLiquido }` |
| Base da TMA | `tmaBase: 'NOMINAL' \| 'REAL'` | ressalva `TMA_BASE` se a base não combina com o fluxo |
| Conclusão | `criterios.margemMinima`, `exposicaoMaximaAceitavel`, `retornoMinimoSobreExposicao` | `conclusao.classificacao` (`VIAVEL`, `VIAVEL_COM_PENDENCIAS`, `INVIAVEL`), `conclusao.criteriosPendentes`, `indicadores.retornoSobreExposicao`, `vplSobreExposicao`, `trocasDeSinal`, `tirConfiavel` |
| Distrato completo | `vendas.distrato = { modelo: 'COMPLETO', retencaoPct, devolucao: 'HABITE_SE' \| 'PRAZO', devolucaoMeses?, revenda?: { mesesApos, descontoPct } }` | `vendas.devolucoes`, `vendas.retidoDistrato`, `dre.custoDistrato` |
| Inadimplência | `vendas.inadimplencia = { pct, atrasoMeses, perdaPct }` | `vendas.perdaInadimplencia` |
| Estoque pronto | `vendas.estoquePosEntregaPctAm` | `fluxo.custoEstoque`, `dre.custoEstoque`, `vendas.estoque` |
| Financiamento | `financiamento.amortizacaoRepassePct` | amortizações mensais em `fluxo.financiamentoAmortizado` |
| Terreno | `terrenos[].encargos[]` (IPTU etc.), `terrenos[].cronogramas = { itbi?, outorga?, comissao? }` | `terreno.itens[].encargos` |
| Obra | `obra.contingenciaPct`, `obra.projetosPagamento`, `obra.infraPagamento`, `obra.manutencaoParcelas` | `obra.contingencia` |
| Tributação | `tributacao = { regime, patrimonioAfetacao, mesOpcaoRet? }` | ressalvas `RET_SEM_AFETACAO`, `RET_ALIQUOTA`, `REFORMA_REGIME_REGULAR` |
| Faixas de referência | `referencias = { nome?, terrenoPctVgvMax?, obraPctVgvMax?, margemMin?, eficienciaMin?, eficienciaMax?, ticketMin?, ticketMax? }` | `referencias[] = { indicador, valor, min?, max?, dentro }`, ressalva `FORA_FAIXA_REFERENCIA` |

Regras da correção monetária: o saldo de cada contrato é corrigido da venda (ou de `mesInicio`, o que for maior) até o
pagamento de cada parcela, limitado ao fim da obra; depois das chaves vale `posChaves`, se informado. `reajustarTabela`
também corrige o preço entre `mesInicio` e a venda. Na obra, cada desembolso é corrigido desde `mesInicio`. Comissões
continuam sobre o valor de contrato; impostos incidem sobre a receita corrigida (Lei 10.931/2004, art. 4º, § 1º).
Vendas personalizadas e terreno não são corrigidos.

Funções de análise (cada uma recalcula o motor inteiro):

| Arquivo | Função | Para quê |
|---|---|---|
| `src/motor/estresse.ts` | `aplicarEstresse`, `cenarios`, `tornado` | Preço, custo, velocidade de vendas, prazo de obra, juros, índices, distratos e terreno; cenários lado a lado; ordem de impacto |
| `src/motor/equilibrio.ts` | `pontoDeEquilibrio`, `equilibrios` | Preço mínimo, custo máximo, valor máximo do terreno e lentidão máxima das vendas para um alvo de margem, VPL ou lucro |
| `src/motor/simulacao.ts` | `simular` | Monte Carlo com distribuições triangulares e semente fixa |
| `src/motor/triagem.ts` | `triagemTerreno` | Conta estática do valor máximo do terreno a partir dos índices urbanísticos |
| `src/motor/comparar.ts` | `compararEstudos`, `compararTributacao` | Vários estudos ou conjuntos de alíquotas lado a lado |
| `src/motor/tabela.ts` | `tabelaVendas` | Tabela unidade a unidade com ajustes e rateio de custo |

As premissas padrão de cenários, tornado e simulação são pontos de partida editáveis, não estatísticas de mercado.
O motor não traz alíquotas de regimes diferentes do informado nem calcula o regime regular de IBS e CBS.

## App web e servidor

- `web/`: app React (Vite). O motor roda no navegador, então cada alteração recalcula na hora.
  Abas de resultado (resumo com conclusão, indicadores e gráfico do caixa acumulado; fluxo mensal com
  exportação CSV; DRE; matriz de sensibilidade) e de entrada (geral, terrenos, produto, obra, vendas,
  despesas e impostos, financiamento e investidores, JSON para campos sem tela).
- `server/index.ts`: API Fastify com Postgres. Cada estudo é um documento JSONB; cada salvamento grava
  uma nova versão em `estudo_versoes` (histórico completo, nada é apagado; "arquivar" só esconde da lista).
  Salvamento com controle de concorrência (versão esperada). Acesso por senha única (uso interno),
  cookie de sessão assinado, `httpOnly`, `sameSite=strict`, `secure` em produção.
- Importação: o botão Importar aceita um estudo deste sistema (qualquer versão do esquema) ou o estado
  de um estudo do EVE v3.

### Rodar localmente

```bash
npm install
cp .env.example .env   # preencher
# terminal 1 (API):  set -a; . ./.env; set +a; npm run dev:server
# terminal 2 (web):  npm run dev:web     -> http://localhost:5173
```

### Produção (VPS)

```bash
npm ci && npm run build          # gera dist/web
set -a; . ./.env; set +a
NODE_ENV=production npm start    # serve API + app em HOST:PORTA
```

Colocar atrás de um proxy HTTPS (Caddy ou Nginx) e de um gerenciador de processo (systemd ou pm2).
O servidor cria as tabelas na primeira execução. Backup: `pg_dump` diário do banco.

Kit em `deploy/` para instalar num VPS que já roda outros sistemas, sem tocar neles:
`diagnostico.sh` (somente leitura) e `instalar.sh SUBDOMINIO pacote.tar.gz [PORTA]` (usuário, pasta, Node, banco
e serviço próprios; instala o Postgres do Ubuntu se não houver; acrescenta um bloco delimitado no fim do Caddyfile,
com cópia de segurança, `caddy validate` e restauração automática se falhar), além de `viabilidade.service`.
Atenção: o `install.sh` do ObraGest reescreve o Caddyfile inteiro; se ele for rodado de novo, rode também o
`instalar.sh` daqui para recolocar o bloco do subdomínio.

import { Fragment, useState } from 'react';
import type { Fluxo, Resultado } from '../../src/motor/calcular';
import type { Estudo } from '../../src/motor/tipos';
import { moeda, rotuloMes } from '../formato';
import { ETAPAS, type IdEtapa } from './etapas';
import { GraficoLinhas } from './GraficoLinhas';
import { Bloco, CabecalhoEtapa, ComoFunciona, Conferencia, LinhaDoTempo, RessalvasDaEtapa, rotuloMesLongo } from './moldura';
import { marcosDoEstudo } from './VisaoGeral';

type Chave = keyof Fluxo;
/** [rótulo, chave, sinal para mostrar (saídas negativas)] */
type Linha = [string, Chave, number];
interface Grupo {
  titulo: string;
  linhas: Linha[];
  total?: { rotulo: string; chave?: Chave; calc?: (k: number) => number };
}

const soma = (v: number[]) => v.reduce((a, x) => a + x, 0);

export function FluxoEtapa({ r, e, ir }: { r: Resultado; e: Estudo; ir: (id: IdEtapa) => void }) {
  const etapa = ETAPAS.find((x) => x.id === 'fluxo')!;
  const f = r.fluxo;
  const [escala, setEscala] = useState<'anual' | 'mensal'>('anual');
  const [vazias, setVazias] = useState(false);
  const [abertos, setAbertos] = useState<Set<string>>(new Set(['Entradas', 'Saídas operacionais']));

  const v = (k: Chave) => f[k] as number[];
  const temFin = soma(v('financiamentoLiberado').map(Math.abs)) > 0.5;
  const temInv = soma(v('investidorAporte').map(Math.abs)) > 0.5;
  const grupos: Grupo[] = [
    {
      titulo: 'Entradas',
      linhas: [['Receita das vendas', 'receita', 1], ...(soma(v('correcaoReceita')) > 0.5 ? ([['  dos quais correção monetária', 'correcaoReceita', 1]] as Linha[]) : [])],
    },
    {
      titulo: 'Saídas operacionais',
      linhas: [
        ['Terreno', 'terreno', -1],
        ['Obra', 'obra', -1],
        ['Taxa de administração', 'taxaAdm', -1],
        ['Manutenção pós-obra', 'manutencao', -1],
        ['Marketing', 'marketing', -1],
        ['Comissões', 'comissao', -1],
        ['Taxa de incorporação', 'taxaIncorporacao', -1],
        ['Impostos sobre a receita', 'impostosReceita', -1],
        ['Impostos sobre o lucro', 'impostosLucro', -1],
        ['Distratos', 'custoDistrato', -1],
        ['Estoque pronto', 'custoEstoque', -1],
      ],
      total: { rotulo: 'Saldo operacional (antes de banco e investidores)', chave: 'saldoOperacional' },
    },
    ...(temFin
      ? [
          {
            titulo: 'Financiamento à produção',
            linhas: [
              ['Liberações do banco', 'financiamentoLiberado', 1],
              ['Amortizações', 'financiamentoAmortizado', 1],
              ['Juros', 'jurosProducao', 1],
              ['Custos embutidos', 'custosEmbutidos', 1],
            ] as Linha[],
            total: { rotulo: 'Fluxo com o banco (base do VPL e da TIR)', chave: 'exposicaoOperacional' as Chave },
          },
        ]
      : []),
    ...(temInv
      ? [
          {
            titulo: 'Investidores',
            linhas: [
              ['Aportes', 'investidorAporte', 1],
              ['Devoluções', 'investidorPagamento', -1],
            ] as Linha[],
            total: { rotulo: 'Fluxo com banco e investidores', chave: 'exposicaoTotal' as Chave },
          },
        ]
      : []),
  ];

  // Colunas: meses ou anos civis.
  const n = f.meses;
  const anoDe = (m: number) => Number(rotuloMesLongo(e.mesBase, m).split('/')[1]);
  const colunas: { rotulo: string; sub: string; meses: number[] }[] = [];
  if (escala === 'mensal') for (let m = 1; m <= n; m++) colunas.push({ rotulo: String(m), sub: rotuloMes(e.mesBase, m), meses: [m] });
  else
    for (let m = 1; m <= n; m++) {
      const a = String(anoDe(m));
      const c = colunas.find((x) => x.rotulo === a);
      if (c) c.meses.push(m);
      else colunas.push({ rotulo: a, sub: '', meses: [m] });
    }
  colunas.forEach((c) => c.meses.length > 1 && (c.sub = `${rotuloMes(e.mesBase, c.meses[0]).split('/')[0]}–${rotuloMes(e.mesBase, c.meses[c.meses.length - 1]).split('/')[0]}`));
  const somaCol = (vet: number[], c: { meses: number[] }) => c.meses.reduce((a, m) => a + (vet[m - 1] ?? 0), 0);
  const acum = f.exposicaoTotalAcum;
  const pior = Math.min(0, ...acum);
  const mesPior = acum.indexOf(pior) + 1;
  const colPior = colunas.findIndex((c) => c.meses.includes(mesPior));
  const mil = (x: number) => (Math.abs(x) < 0.5 ? '–' : (x / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 0 }));
  const t = marcosDoEstudo(r, e);

  const csv = () => {
    const cab = ['Grupo', 'Linha', ...colunas.map((c) => `${c.rotulo} ${c.sub}`.trim()), 'Total'];
    const linhas: string[][] = [];
    for (const g of grupos) {
      for (const [nome, k, s] of g.linhas) {
        const vet = v(k).map((x) => x * s);
        linhas.push([g.titulo, nome.trim(), ...colunas.map((c) => somaCol(vet, c).toFixed(2).replace('.', ',')), soma(vet).toFixed(2).replace('.', ',')]);
      }
      if (g.total?.chave) {
        const vet = v(g.total.chave);
        linhas.push([g.titulo, g.total.rotulo, ...colunas.map((c) => somaCol(vet, c).toFixed(2).replace('.', ',')), soma(vet).toFixed(2).replace('.', ',')]);
      }
    }
    linhas.push(['', 'Caixa acumulado', ...colunas.map((c) => (acum[c.meses[c.meses.length - 1] - 1] ?? 0).toFixed(2).replace('.', ',')), '']);
    const txt = [cab, ...linhas].map((l) => l.map((c) => `"${c}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + txt], { type: 'text/csv;charset=utf-8' }));
    a.download = `${e.nome} - fluxo de caixa (${escala}).csv`;
    a.click();
  };

  const linhaValores = (vet: number[], classe = '') => (
    <>
      <td className={`dir total ${classe}`}>{mil(soma(vet))}</td>
      {colunas.map((c, k) => {
        const x = somaCol(vet, c);
        return (
          <td key={k} className={`dir ${x < -0.5 ? 'neg' : ''} ${k === colPior ? 'pior' : ''} ${classe}`}>
            {mil(x)}
          </td>
        );
      })}
    </>
  );

  return (
    <>
      <CabecalhoEtapa etapa={etapa} />
      <RessalvasDaEtapa r={r} id="fluxo" />
      <ComoFunciona>
        <p>
          O fluxo de caixa junta, mês a mês, tudo o que entra e sai do empreendimento, pelo <b>método direto</b>: entradas das vendas, saídas operacionais
          (terreno, obra, despesas e impostos), e depois o efeito do banco e dos investidores. Esta página não tem campos: os valores vêm das outras páginas.
        </p>
        <p>
          O <b>saldo operacional</b> mostra o negócio sozinho. O <b>fluxo com o banco</b> é a base do VPL e da TIR. O <b>caixa acumulado</b> (com banco e
          investidores) mostra quanto dinheiro da empresa fica aplicado em cada momento; o pior mês é a exposição máxima, destacado na tabela.
        </p>
      </ComoFunciona>

      <Bloco n={1} titulo="Cronograma" subtitulo="Os marcos que movem o caixa.">
        <LinhaDoTempo marcos={t.marcos} faixas={t.faixas} meses={n} mesBase={e.mesBase} />
      </Bloco>

      <Bloco n={2} titulo="Caixa acumulado" subtitulo="Soma do fluxo desde o mês 1. Abaixo de zero, é dinheiro da empresa aplicado no empreendimento.">
        <GraficoLinhas
          mesBase={e.mesBase}
          series={[
            { nome: 'Saldo operacional acumulado', cor: '#2F5DA8', valores: (() => { let a = 0; return f.saldoOperacional.map((x) => (a += x)); })(), tracejada: true },
            { nome: 'Caixa acumulado (com banco e investidores)', cor: '#DA795B', valores: acum },
          ]}
        />
      </Bloco>

      <Bloco
        n={3}
        titulo="Fluxo de caixa"
        subtitulo="Valores em R$ mil. Saídas com sinal negativo. Clique no nome de um grupo para abrir ou fechar as linhas."
        acoes={
          <>
            <div className="segmentado">
              <button className={escala === 'anual' ? 'ativo' : ''} onClick={() => setEscala('anual')}>
                Por ano
              </button>
              <button className={escala === 'mensal' ? 'ativo' : ''} onClick={() => setEscala('mensal')}>
                Por mês
              </button>
            </div>
            <label className="liga">
              <input type="checkbox" checked={vazias} onChange={(ev) => setVazias(ev.target.checked)} /> linhas zeradas
            </label>
            <button className="botao leve" onClick={csv}>
              Baixar para Excel (CSV)
            </button>
          </>
        }
      >
        <div className="rolagem-x fluxo-v2-caixa">
          <table className="tabela-v2 fluxo-v2">
            <thead>
              <tr>
                <th className="fixa">Linha</th>
                <th className="dir">Total</th>
                {colunas.map((c, k) => (
                  <th key={k} className={`dir ${k === colPior ? 'pior' : ''}`}>
                    {c.rotulo}
                    <br />
                    <span className="cinza">{c.sub}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => {
                const aberto = abertos.has(g.titulo);
                const visiveis = g.linhas.filter(([, k]) => vazias || v(k).some((x) => Math.abs(x) > 0.005));
                const subtotal = f.meses ? Array.from({ length: n }, (_, i) => visiveis.reduce((a, [, k, s]) => (k === 'correcaoReceita' ? a : a + (v(k)[i] ?? 0) * s), 0)) : [];
                return (
                  <Fragment key={g.titulo}>
                    <tr
                      className="grupo-fluxo"
                      onClick={() =>
                        setAbertos((x) => {
                          const nn = new Set(x);
                          if (nn.has(g.titulo)) nn.delete(g.titulo);
                          else nn.add(g.titulo);
                          return nn;
                        })
                      }
                    >
                      <td className="fixa">
                        {aberto ? '▾' : '▸'} {g.titulo}
                      </td>
                      {linhaValores(subtotal)}
                    </tr>
                    {aberto &&
                      visiveis.map(([nome, k, s]) => (
                        <tr key={k} className={nome.startsWith('  ') ? 'memo' : ''}>
                          <td className="fixa filha">{nome.trim()}</td>
                          {linhaValores(v(k).map((x) => x * s))}
                        </tr>
                      ))}
                    {g.total?.chave && (
                      <tr className="total-fluxo">
                        <td className="fixa">{g.total.rotulo}</td>
                        {linhaValores(v(g.total.chave))}
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              <tr className="acumulado-fluxo">
                <td className="fixa">Caixa acumulado no fim do período</td>
                <td className="dir total" />
                {colunas.map((c, k) => {
                  const x = acum[c.meses[c.meses.length - 1] - 1] ?? 0;
                  return (
                    <td key={k} className={`dir ${x < -0.5 ? 'neg' : ''} ${k === colPior ? 'pior' : ''}`}>
                      {mil(x)}
                    </td>
                  );
                })}
              </tr>
              {temFin && (
                <tr className="memo">
                  <td className="fixa">Saldo devedor do banco no fim do período</td>
                  <td className="dir total" />
                  {colunas.map((c, k) => (
                    <td key={k} className={`dir ${k === colPior ? 'pior' : ''}`}>
                      {mil(f.saldoDevedorProducao[c.meses[c.meses.length - 1] - 1] ?? 0)}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="nota">
          A coluna destacada contém o pior mês do caixa ({rotuloMesLongo(e.mesBase, mesPior)}, {moeda(pior)}). Para mudar qualquer valor, vá à página de origem:{' '}
          <button className="link-v2" onClick={() => ir('vendas')}>
            Vendas
          </button>
          ,{' '}
          <button className="link-v2" onClick={() => ir('obra')}>
            Obra
          </button>
          ,{' '}
          <button className="link-v2" onClick={() => ir('despesas')}>
            Despesas
          </button>
          ,{' '}
          <button className="link-v2" onClick={() => ir('capital')}>
            Financiamento
          </button>
          .
        </p>
      </Bloco>

      <Conferencia
        itens={[
          { rotulo: 'Entradas', valor: moeda(soma(f.receita)) },
          { rotulo: 'Saídas operacionais', valor: moeda(soma(f.receita) - soma(f.saldoOperacional)) },
          { rotulo: 'Saldo operacional', valor: moeda(soma(f.saldoOperacional)), nota: 'antes de banco e investidores' },
          { rotulo: 'Caixa final', valor: moeda(acum[acum.length - 1] ?? 0), nota: 'igual ao lucro do estudo', estado: Math.abs((acum[acum.length - 1] ?? 0) - r.dre.lucroLiquido) < 1 ? 'ok' : 'alerta' },
          { rotulo: 'Pior mês', valor: moeda(pior), nota: rotuloMesLongo(e.mesBase, mesPior) },
        ]}
      />
    </>
  );
}

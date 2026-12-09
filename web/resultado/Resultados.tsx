import { useMemo, useState } from 'react';
import type { Fluxo, Resultado } from '../../src/motor/calcular';
import { matrizSensibilidade, VARIACOES_PADRAO, type CelulaSensibilidade } from '../../src/motor/sensibilidade';
import type { Estudo } from '../../src/motor/tipos';
import { mil, moeda, moeda2, pct, rotuloMes } from '../formato';
import { GraficoExposicao } from './GraficoExposicao';

const Tile = ({ rotulo, valor, sub }: { rotulo: string; valor: string; sub?: string }) => (
  <div className="tile">
    <span className="rotulo">{rotulo}</span>
    <span className="numero">{valor}</span>
    {sub && <span className="sub">{sub}</span>}
  </div>
);

export function Resumo({ r, e }: { r: Resultado; e: Estudo }) {
  const i = r.indicadores;
  const d = r.dre;
  return (
    <>
      <div className={`conclusao ${r.conclusao.viavel ? 'ok' : 'nao'}`}>
        <span className="selo">{r.conclusao.viavel ? '✓ Viável' : '✕ Não viável'}</span>
        {r.conclusao.motivos.length > 0 && (
          <ul>
            {r.conclusao.motivos.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="tiles">
        <Tile rotulo="VGV bruto" valor={moeda(r.mix.vgvBruto)} sub={`${r.mix.unidades} unidades`} />
        <Tile rotulo="Receita líquida" valor={moeda(d.receitaLiquida)} />
        <Tile rotulo="Lucro" valor={moeda(d.lucroLiquido)} sub={`margem ${pct(d.margemReceita, 1)} da receita`} />
        <Tile rotulo="VPL" valor={moeda(i.vpl)} sub={`TMA ${pct(e.tmaAa, 1)} a.a.`} />
        <Tile rotulo="MIRR" valor={i.mirrAa === null ? '—' : `${pct(i.mirrAa, 1)} a.a.`} sub={i.mirrAm === null ? '' : `${pct(i.mirrAm, 2)} a.m.`} />
        <Tile rotulo="TIR" valor={i.tirAm === null ? '—' : `${pct(i.tirAm, 2)} a.m.`} sub="pode ser enganosa com fluxo irregular" />
        <Tile rotulo="Exposição máxima" valor={moeda(i.exposicaoMaxima)} sub={`mês ${i.mesExposicaoMaxima} · ${rotuloMes(e.mesBase, i.mesExposicaoMaxima)}`} />
        <Tile rotulo="Payback" valor={i.paybackDefinitivo === null ? 'não ocorre' : `mês ${i.paybackDefinitivo}`} sub={i.paybackDefinitivo ? rotuloMes(e.mesBase, i.paybackDefinitivo) : ''} />
        <Tile rotulo="ROI" valor={pct(i.roi, 1)} />
      </div>
      <GraficoExposicao r={r} mesBase={e.mesBase} />
      <Ressalvas r={r} />
    </>
  );
}

export function Ressalvas({ r }: { r: Resultado }) {
  if (!r.ressalvas.length) return <p className="nota">Nenhuma ressalva.</p>;
  return (
    <section className="secao">
      <header>
        <h3>Ressalvas</h3>
      </header>
      <ul className="ressalvas">
        {r.ressalvas.map((x, k) => (
          <li key={k} className={x.nivel === 'IMPEDITIVA' ? 'imp' : 'obs'}>
            <span className="nivel">{x.nivel === 'IMPEDITIVA' ? '⛔ Impeditiva' : 'ⓘ Observação'}</span> {x.mensagem}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Dre({ r }: { r: Resultado }) {
  const d = r.dre;
  const base = d.receitaLiquida || 1;
  const L = ({ n, v, forte, neg }: { n: string; v: number; forte?: boolean; neg?: boolean }) =>
    v === 0 && !forte ? null : (
      <tr className={forte ? 'forte' : ''}>
        <td>{n}</td>
        <td className="dir">{moeda2(neg ? -v : v)}</td>
        <td className="dir cinza">{pct((neg ? -v : v) / base, 2)}</td>
      </tr>
    );
  return (
    <section className="secao">
      <header>
        <h3>Demonstração de resultado</h3>
      </header>
      <p className="nota">Derivada do fluxo de caixa: cada linha é a soma da série mensal correspondente, então o lucro é igual ao caixa acumulado.</p>
      <table className="tabela dre">
        <tbody>
          <L n="Receita líquida de vendas" v={d.receitaLiquida} forte />
          <L n="Terreno" v={d.terreno} neg />
          <L n="Obra" v={d.obra} neg />
          <L n="Impostos sobre a receita" v={d.impostosReceita} neg />
          <L n="Manutenção pós-obra" v={d.manutencao} neg />
          <L n="Custo de distrato" v={d.custoDistrato} neg />
          <L n="Lucro bruto" v={d.lucroBruto} forte />
          <L n="Marketing" v={d.marketing} neg />
          <L n="Comissões" v={d.comissao} neg />
          <L n="Taxa de administração" v={d.taxaAdm} neg />
          <L n="Taxa de incorporação" v={d.taxaIncorporacao} neg />
          <L n="Juros da produção" v={d.jurosProducao} neg />
          <L n="Custos embutidos do financiamento" v={d.custosEmbutidos} neg />
          <L n="Remuneração de investidores" v={d.jurosInvestidor} neg />
          <L n="Lucro operacional" v={d.lucroOperacional} forte />
          <L n="Impostos sobre o lucro" v={d.impostosLucro} neg />
          <L n="Lucro líquido" v={d.lucroLiquido} forte />
        </tbody>
      </table>
    </section>
  );
}

const LINHAS: [string, keyof Fluxo, number][] = [
  ['Receita', 'receita', 1],
  ['Terreno', 'terreno', -1],
  ['Obra', 'obra', -1],
  ['Marketing', 'marketing', -1],
  ['Comissões', 'comissao', -1],
  ['Custo de distrato', 'custoDistrato', -1],
  ['Impostos s/ receita', 'impostosReceita', -1],
  ['Impostos s/ lucro', 'impostosLucro', -1],
  ['Taxa de administração', 'taxaAdm', -1],
  ['Manutenção', 'manutencao', -1],
  ['Taxa de incorporação', 'taxaIncorporacao', -1],
  ['Saldo operacional', 'saldoOperacional', 1],
  ['Financiamento liberado', 'financiamentoLiberado', 1],
  ['Amortização', 'financiamentoAmortizado', 1],
  ['Juros da produção', 'jurosProducao', 1],
  ['Custos embutidos', 'custosEmbutidos', 1],
  ['Saldo devedor', 'saldoDevedorProducao', 1],
  ['Aporte de investidores', 'investidorAporte', 1],
  ['Pagamento a investidores', 'investidorPagamento', -1],
  ['Fluxo operacional', 'exposicaoOperacional', 1],
  ['Acumulado operacional', 'exposicaoOperacionalAcum', 1],
  ['Fluxo total', 'exposicaoTotal', 1],
  ['Acumulado total', 'exposicaoTotalAcum', 1],
];
const FORTES = new Set(['saldoOperacional', 'exposicaoOperacional', 'exposicaoTotal', 'exposicaoTotalAcum', 'receita']);

export function FluxoMensal({ r, e }: { r: Resultado; e: Estudo }) {
  const [vazias, setVazias] = useState(false);
  const linhas = LINHAS.filter(([, k]) => vazias || (r.fluxo[k] as number[]).some((x) => Math.abs(x) > 0.005));
  const meses = Array.from({ length: r.fluxo.meses }, (_, i) => i + 1);
  const csv = () => {
    const cab = ['Linha', ...meses.map((m) => `${m} (${rotuloMes(e.mesBase, m)})`), 'Total'];
    const corpo = LINHAS.map(([n, k, s]) => {
      const v = (r.fluxo[k] as number[]).map((x) => x * s);
      const tot = k.endsWith('Acum') || k === 'saldoDevedorProducao' ? '' : v.reduce((a, b) => a + b, 0).toFixed(2).replace('.', ',');
      return [n, ...v.map((x) => x.toFixed(2).replace('.', ',')), tot];
    });
    const txt = [cab, ...corpo].map((l) => l.map((c) => `"${c}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + txt], { type: 'text/csv;charset=utf-8' }));
    a.download = `${e.nome} - fluxo.csv`;
    a.click();
  };
  return (
    <section className="secao">
      <header>
        <h3>Fluxo de caixa mensal (R$ mil)</h3>
        <span>
          <label className="check">
            <input type="checkbox" checked={vazias} onChange={(ev) => setVazias(ev.target.checked)} /> mostrar linhas zeradas
          </label>{' '}
          <button className="botao leve" onClick={csv}>
            Baixar CSV (Excel)
          </button>
        </span>
      </header>
      <div className="rolagem">
        <table className="tabela fluxo">
          <thead>
            <tr>
              <th className="fixa">Linha</th>
              <th className="dir">Total</th>
              {meses.map((m) => (
                <th key={m} className="dir">
                  {m}
                  <br />
                  <span className="cinza">{rotuloMes(e.mesBase, m)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map(([n, k, s]) => {
              const v = (r.fluxo[k] as number[]).map((x) => x * s);
              const acum = k.endsWith('Acum') || k === 'saldoDevedorProducao';
              return (
                <tr key={k} className={FORTES.has(k) ? 'forte' : ''}>
                  <td className="fixa">{n}</td>
                  <td className="dir">{acum ? '' : mil(v.reduce((a, b) => a + b, 0))}</td>
                  {v.map((x, i) => (
                    <td key={i} className={`dir ${x < -0.5 ? 'neg' : ''}`}>
                      {mil(x)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="nota">Saídas com sinal negativo, em vermelho. Clique em "mostrar linhas zeradas" para ver todas as linhas do fluxo.</p>
    </section>
  );
}

type Metrica = 'vpl' | 'lucro' | 'margem' | 'mirrAa' | 'exposicaoMaxima';
const METRICAS: [Metrica, string, (c: CelulaSensibilidade) => string][] = [
  ['vpl', 'VPL', (c) => moeda(c.vpl)],
  ['lucro', 'Lucro', (c) => moeda(c.lucro)],
  ['margem', 'Margem', (c) => pct(c.margem, 1)],
  ['mirrAa', 'MIRR a.a.', (c) => (c.mirrAa === null ? '—' : pct(c.mirrAa, 1))],
  ['exposicaoMaxima', 'Exposição máxima', (c) => moeda(c.exposicaoMaxima)],
];

export function Sensibilidade({ e }: { e: Estudo }) {
  const [met, setMet] = useState<Metrica>('vpl');
  const m = useMemo(() => {
    try {
      return matrizSensibilidade(e);
    } catch {
      return null;
    }
  }, [e]);
  if (!m) return <p className="nota">Corrija os erros do estudo para ver a sensibilidade.</p>;
  const fmt = METRICAS.find((x) => x[0] === met)![2];
  const sinal = (v: number) => (v > 0 ? '+' : '') + pct(v, 0);
  return (
    <section className="secao">
      <header>
        <h3>Sensibilidade: preço de venda × custo de obra</h3>
        <span className="segmentado">
          {METRICAS.map(([k, n]) => (
            <button key={k} className={k === met ? 'ativo' : ''} onClick={() => setMet(k)}>
              {n}
            </button>
          ))}
        </span>
      </header>
      <p className="nota">Cada célula recalcula o estudo inteiro. Preço varia o preço por m² de todas as tipologias; custo varia custo por m², projetos, infraestrutura e verbas. Célula verde = viável pelos critérios.</p>
      <table className="tabela matriz">
        <thead>
          <tr>
            <th>Preço ↓ · Custo →</th>
            {VARIACOES_PADRAO.map((c) => (
              <th key={c} className="dir">
                {sinal(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {m.map((linha, i) => (
            <tr key={i}>
              <th>{sinal(VARIACOES_PADRAO[i])}</th>
              {linha.map((c, j) => (
                <td key={j} className={`dir ${c.viavel ? 'viavel' : 'inviavel'} ${c.variacaoPreco === 0 && c.variacaoCusto === 0 ? 'base' : ''}`}>
                  {c.viavel ? '✓ ' : '✕ '}
                  {fmt(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

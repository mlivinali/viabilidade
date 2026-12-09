import { Grade, Moeda, NumOpc, Pct, Secao, Texto, Campo } from '../ui';
import type { PropsAba } from './comum';
import { rotuloMes } from '../formato';

export function Geral({ e, set }: PropsAba) {
  return (
    <>
      <Secao titulo="Estudo">
        <Grade>
          <Texto rotulo="Nome" valor={e.nome} largura={320} onChange={(v) => set((d) => void (d.nome = v))} />
          <Campo rotulo="Mês-base" dica="O mês 1 do fluxo é o mês seguinte ao mês-base.">
            <input type="month" value={e.mesBase} onChange={(ev) => set((d) => void (d.mesBase = ev.target.value))} />
          </Campo>
          <Campo rotulo="Mês 1 do fluxo">
            <span className="valor">{rotuloMes(e.mesBase, 1)}</span>
          </Campo>
          <NumOpc
            rotulo="Horizonte mínimo"
            sufixo="meses"
            valor={e.horizonteMeses}
            dica="O motor estende o horizonte se houver movimento depois."
            onChange={(v) => set((d) => void (d.horizonteMeses = v))}
          />
        </Grade>
      </Secao>
      <Secao titulo="Critérios de decisão" nota="O estudo é viável quando não há ressalva impeditiva, VPL ≥ 0, MIRR ≥ TMA e os critérios abaixo, se informados, são atendidos.">
        <Grade>
          <Pct rotulo="TMA (ao ano)" valor={e.tmaAa} onChange={(v) => set((d) => void (d.tmaAa = v))} />
          <Pct
            rotulo="Margem mínima"
            valor={e.criterios?.margemMinima}
            dica="Lucro ÷ receita líquida"
            onChange={(v) => set((d) => void ((d.criterios ??= {}).margemMinima = v || undefined))}
          />
          <Moeda
            rotulo="Exposição máxima aceitável"
            valor={e.criterios?.exposicaoMaximaAceitavel}
            onChange={(v) => set((d) => void ((d.criterios ??= {}).exposicaoMaximaAceitavel = v || undefined))}
          />
        </Grade>
      </Secao>
    </>
  );
}

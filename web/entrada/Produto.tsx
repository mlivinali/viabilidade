import { decimal, inteiro, moeda } from '../formato';
import { Botao, NumInput, Secao } from '../ui';
import { novoId, type PropsAba } from './comum';
import { confirmar } from '../v2/dialogo';

export function Produto({ e, set, r }: PropsAba) {
  const m = r?.mix;
  return (
    <Secao
      titulo="Mix de produto"
      acoes={
        <Botao tipo="leve" onClick={() => set((d) => void d.mix.push({ id: novoId('tip'), nome: 'Nova tipologia', quantidade: 1, areaPrivativa: 0, precoM2: 0 }))}>
          + tipologia
        </Botao>
      }
    >
      <table className="tabela">
        <thead>
          <tr>
            <th>Tipologia</th>
            <th>Unidades</th>
            <th>Área privativa (m²)</th>
            <th>Preço por m² (R$)</th>
            <th className="dir">Ticket</th>
            <th className="dir">VGV</th>
            <th className="dir">Permutadas</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {e.mix.map((t, i) => (
            <tr key={t.id}>
              <td>
                <input value={t.nome} style={{ width: 300 }} onChange={(ev) => set((d) => void (d.mix[i].nome = ev.target.value))} />
              </td>
              <td>
                <NumInput valor={t.quantidade} largura={60} onChange={(v) => set((d) => void (d.mix[i].quantidade = v ?? 0))} />
              </td>
              <td>
                <NumInput valor={t.areaPrivativa} largura={90} onChange={(v) => set((d) => void (d.mix[i].areaPrivativa = v ?? 0))} />
              </td>
              <td>
                <NumInput valor={t.precoM2} largura={100} onChange={(v) => set((d) => void (d.mix[i].precoM2 = v ?? 0))} />
              </td>
              <td className="dir">{moeda(t.areaPrivativa * t.precoM2)}</td>
              <td className="dir">{moeda(t.quantidade * t.areaPrivativa * t.precoM2)}</td>
              <td className="dir">{m?.unidadesPermutadas[t.id] ? inteiro(m.unidadesPermutadas[t.id]) : ''}</td>
              <td>
                <button
                  className="x"
                  title="Remover"
                  onClick={() => {
                    void confirmar(`Remover a tipologia "${t.nome}"?`, { confirmar: 'Remover', perigo: true, texto: 'Dá para desfazer com Ctrl+Z.' }).then((ok) => ok && set((d) => void d.mix.splice(i, 1)));
                  }}
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
        {m && (
          <tfoot>
            <tr>
              <td>Total</td>
              <td>{inteiro(m.unidades)}</td>
              <td>{decimal(m.areaPrivativa)}</td>
              <td>{moeda(m.precoMedioM2)} médio</td>
              <td></td>
              <td className="dir">{moeda(m.vgvBruto)}</td>
              <td className="dir">{moeda(m.vgvPermuta)}</td>
              <td></td>
            </tr>
          </tfoot>
        )}
      </table>
      {m && (
        <p className="resumo">
          VGV bruto {moeda(m.vgvBruto)} − permuta física {moeda(m.vgvPermuta)} = <b>VGV líquido {moeda(m.vgvLiquido)}</b>
        </p>
      )}
    </Secao>
  );
}

import json, sys
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter
wb = load_workbook(sys.argv[1], data_only=True)
f = wb['8. Fluxo de Caixa']
cols = [get_column_letter(c) for c in range(5, 5+80)]  # E..CF
def num(v):
    return float(v) if isinstance(v,(int,float)) and not isinstance(v,bool) else 0.0
def row(r): return [num(f[f'{c}{r}'].value) for c in cols]
def soma(r0, r1): 
    out=[0.0]*80
    for r in range(r0, r1+1):
        v=row(r); out=[a+b for a,b in zip(out,v)]
    return out
g = {
 'meses': [int(f[f'{c}7'].value) for c in cols],
 'vendasNominais': row(12), 'sinal': row(13),
 'mensais': soma(14,74), 'semestrais': soma(78,125), 'anuais': soma(131,180),
 'personalizadas': row(186), 'repasse': row(190), 'difSemestrais': row(191), 'difAnuais': row(192),
 'receitaBruta': row(194), 'descontoPersonalizadas': row(197), 'receitaLiquida': row(200),
 'lote': row(204), 'obra': row(205), 'marketing': row(206), 'comissao': row(207), 'distrato': row(208),
 'impostosReceita': row(209), 'impostosLucro': row(210), 'taxaAdm': row(211), 'manutencao': row(212),
 'taxaIncorporacao': row(213), 'saldo': row(221), 'financiamento': row(231), 'financiamentoPago': row(234),
 'jurosProducao': row(236), 'exposicaoOperacional': row(245), 'exposicaoOperacionalAcum': row(246),
 'exposicaoTotalAcum': row(249),
}
e = wb['9. Exposição mensal']; r = wb['10. Resultado da viabilidade']
g['kpis'] = {'exposicaoMaxima': e['C7'].value, 'vpl': e['C9'].value, 'tirDigitada': e['K7'].value, 'payback': e['K9'].value}
g['dre'] = {k: r[c].value for k,c in [('receitaLiquida','C7'),('custosOperacionais','C17'),('lucroBruto','C18'),('marketing','C21'),('comissao','C22'),('taxaAdm','C23'),('taxaIncorporacao','C24'),('jurosProducao','C28'),('despesas','C31'),('lucroOperacional','C33'),('impostos','C35'),('lucro','C45')]}
json.dump(g, open(sys.argv[2],'w'), indent=1)
print({k:(round(sum(v),2) if isinstance(v,list) else v) for k,v in g.items()})

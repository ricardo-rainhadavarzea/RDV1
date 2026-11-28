import { describe, expect, it } from 'vitest'
import {
  addDias,
  comparativo,
  curvaAPorSetor,
  formatPct,
  formatPP,
  indice,
  listarDatas,
  ordenarPorSequencia,
  ordenarProdutos,
  periodoAnterior,
  semanaDe,
  porDia,
  porProduto,
  porSetor,
  porTurno,
  resumo,
  totalGeral,
} from './rupturaLib'

const L = (data, turno, codigo, produto, setor, disp) => ({ data, turno, codigo, produto, setor, disp })

describe('índice de ruptura', () => {
  it('1 indisponível em 10 checagens = 10,0%', () => {
    expect(indice({ checados: 10, indisp: 1 })).toBe(10)
    expect(formatPct(indice({ checados: 10, indisp: 1 }))).toBe('10,0%')
  })
  it('sem checagens não tem índice', () => {
    expect(indice({ checados: 0, indisp: 0 })).toBeNull()
    expect(formatPct(null)).toBe('—')
  })
  it('formata com vírgula e uma casa', () => {
    expect(formatPct(12.5)).toBe('12,5%')
    expect(formatPP(1.54)).toBe('+1,5 p.p.')
    expect(formatPP(-2)).toBe('-2,0 p.p.')
  })
})

describe('ordenação', () => {
  it('setor A–Z e produto A–Z, sem diferenciar acento/maiúscula', () => {
    const r = ordenarProdutos([
      { nome: 'pão', secao: 'PADARIA' },
      { nome: 'Água', secao: 'bebidas' },
      { nome: 'Açaí', secao: 'Bebidas' },
      { nome: 'Bolo', secao: 'CONFEITARIA' },
      { nome: 'Aveia', secao: 'PADARIA' },
    ])
    expect(r.map((p) => p.nome)).toEqual(['Açaí', 'Água', 'Bolo', 'Aveia', 'pão'])
  })
})

describe('datas', () => {
  it('lista dias e calcula o período anterior de mesma duração', () => {
    expect(listarDatas('2026-11-01', '2026-11-03')).toEqual(['2026-11-01', '2026-11-02', '2026-11-03'])
    expect(addDias('2026-11-01', -1)).toBe('2026-10-31')
    expect(periodoAnterior('2026-11-08', '2026-11-14')).toEqual({ ini: '2026-11-01', fim: '2026-11-07' })
    expect(periodoAnterior('2026-11-14', '2026-11-14')).toEqual({ ini: '2026-11-13', fim: '2026-11-13' })
  })
})

describe('relatórios', () => {
  const linhas = [
    L('2026-11-10', 1, '001', 'Pão', 'PADARIA', true),
    L('2026-11-10', 2, '001', 'Pão', 'PADARIA', false),
    L('2026-11-10', 1, '002', 'Bolo', 'CONFEITARIA', true),
    L('2026-11-11', 3, '001', 'Pão', 'PADARIA', true),
  ]
  it('total geral, por dia, turno, setor e produto', () => {
    expect(totalGeral(linhas)).toMatchObject({ checados: 4, indisp: 1, indice: 25 })
    expect(porDia(linhas).map((d) => [d.chave, d.indice])).toEqual([
      ['2026-11-10', (1 / 3) * 100],
      ['2026-11-11', 0],
    ])
    expect(porTurno(linhas, ['Manhã', 'Tarde', 'Noite']).map((t) => [t.chave, t.checados, t.indice])).toEqual([
      ['Manhã', 2, 0],
      ['Tarde', 1, 100],
      ['Noite', 1, 0],
    ])
    expect(porSetor(linhas).map((s) => s.chave)).toEqual(['CONFEITARIA', 'PADARIA'])
    expect(porProduto(linhas)[0]).toMatchObject({ codigo: '001', produto: 'Pão', setor: 'PADARIA', checados: 3, indisp: 1 })
  })
  it('por produto agrupa pelo código mesmo se o nome mudou, usando o nome mais recente', () => {
    const r = porProduto([
      L('2026-11-10', 1, '001', 'Pão Frances', 'PADARIA', true),
      L('2026-11-11', 1, '001', 'Pão Francês', 'PADARIA', false),
    ])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ produto: 'Pão Francês', checados: 2, indisp: 1 })
  })
  it('comparativo traz a variação em pontos percentuais', () => {
    const anterior = [L('2026-11-03', 1, '001', 'Pão', 'PADARIA', false), L('2026-11-03', 2, '001', 'Pão', 'PADARIA', true)]
    const c = comparativo(linhas, anterior)
    expect(c[0].chave).toBe('Geral')
    expect(c[0].variacao).toBe(25 - 50)
    expect(c.find((x) => x.chave === 'CONFEITARIA').variacao).toBeNull() // sem checagens no período anterior
  })
  it('resumo: datas sem checagem ficam vazias e produto removido da seleção continua no histórico', () => {
    const r = resumo(linhas, '2026-11-10', '2026-11-12')
    expect(r.datas).toHaveLength(3)
    expect(r.grupos.map((g) => g.setor)).toEqual(['CONFEITARIA', 'PADARIA'])
    expect(r.celula('001', '2026-11-10', 2)).toBe(false)
    expect(r.celula('001', '2026-11-12', 1)).toBeUndefined()
  })
})

describe('Curva A por setor', () => {
  it('pega, em cada setor, os produtos que somam 80% do faturamento', () => {
    const vendas = [
      { codigo: 'a', secao: 'PADARIA', total: 500 },
      { codigo: 'b', secao: 'PADARIA', total: 300 },
      { codigo: 'c', secao: 'PADARIA', total: 150 },
      { codigo: 'd', secao: 'PADARIA', total: 50 },
      { codigo: 'x', secao: 'FRITURAS', total: 100 },
      { codigo: 'y', secao: 'FRITURAS', total: 0 }, // sem venda: nunca entra
    ]
    const r = curvaAPorSetor(vendas, 0.8)
    expect([...r].sort()).toEqual(['a', 'b', 'x'])
  })
})

describe('sequência da checagem', () => {
  it('segue a ordem definida na Gestão, misturando setores', () => {
    const r = ordenarPorSequencia([
      { codigo: 'c', nome: 'Coxinha', secao: 'FRITURAS', ordem: 3 },
      { codigo: 'a', nome: 'Pão', secao: 'PADARIA', ordem: 1 },
      { codigo: 'b', nome: 'Bolo', secao: 'CONFEITARIA', ordem: 2 },
      { codigo: 'd', nome: 'Pão Doce', secao: 'PADARIA', ordem: 4 },
    ])
    expect(r.map((p) => p.codigo)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('itens sem ordem vão para o fim, em setor e nome A–Z', () => {
    const r = ordenarPorSequencia([
      { codigo: 'z', nome: 'Zebra', secao: 'PADARIA', ordem: null },
      { codigo: 'a', nome: 'Alfa', secao: 'PADARIA', ordem: null },
      { codigo: 'b', nome: 'Bolo', secao: 'CONFEITARIA', ordem: 2 },
    ])
    expect(r.map((p) => p.codigo)).toEqual(['b', 'a', 'z'])
  })
})

import { naJanela } from './lembreteJanela'

describe('janela do lembrete', () => {
  it('avisa na hora do turno e até 20 minutos depois', () => {
    expect(naJanela('09:00', 9 * 60)).toBe(true)
    expect(naJanela('09:00', 9 * 60 + 20)).toBe(true)
  })
  it('não avisa antes da hora nem depois da janela', () => {
    expect(naJanela('09:00', 9 * 60 - 1)).toBe(false)
    expect(naJanela('09:00', 9 * 60 + 21)).toBe(false)
  })
  it('turno sem hora ou com hora inválida não avisa', () => {
    expect(naJanela('', 600)).toBe(false)
    expect(naJanela(null, 600)).toBe(false)
    expect(naJanela('9h', 600)).toBe(false)
  })
  it('aceita hora sem zero à esquerda', () => {
    expect(naJanela('9:05', 9 * 60 + 5)).toBe(true)
  })
})

describe('semana de segunda a domingo', () => {
  it('sábado 28/11/2026 → 23/11 a 29/11', () => {
    expect(semanaDe('2026-11-28')).toEqual({ ini: '2026-11-23', fim: '2026-11-29' })
  })
  it('segunda-feira abre uma semana nova: 30/11 a 06/12', () => {
    expect(semanaDe('2026-11-30')).toEqual({ ini: '2026-11-30', fim: '2026-12-06' })
  })
  it('domingo ainda pertence à semana que termina nele', () => {
    expect(semanaDe('2026-11-29')).toEqual({ ini: '2026-11-23', fim: '2026-11-29' })
  })
  it('atravessa virada de mês e de ano', () => {
    expect(semanaDe('2026-12-31')).toEqual({ ini: '2026-12-28', fim: '2027-01-03' })
  })
})

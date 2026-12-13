import { describe, it, expect } from 'vitest'
import { somarMinutos, minutosEntre, rotuloDuracao, opcoesDuracao, fimAoMudarInicio, regraAoMudarFim, regraAoAbrirInicio } from '@/lib/agenda/duracao'

describe('somarMinutos', () => {
  it('soma minutos a um horário', () => {
    expect(somarMinutos('08:15', 60)).toBe('09:15')
    expect(somarMinutos('07:00', 30)).toBe('07:30')
  })

  it('passa da meia-noite como já acontecia (23:45 + 30 → 24:15)', () => {
    expect(somarMinutos('23:45', 30)).toBe('24:15')
  })
})

describe('minutosEntre', () => {
  it('conta os minutos entre início e fim', () => {
    expect(minutosEntre('08:00', '09:10')).toBe(70)
  })

  it('fim antes ou igual ao início dá 0', () => {
    expect(minutosEntre('09:00', '08:30')).toBe(0)
    expect(minutosEntre('09:00', '09:00')).toBe(0)
  })
})

describe('rotuloDuracao', () => {
  it('escreve a duração do jeito curto', () => {
    expect(rotuloDuracao(15)).toBe('15 min')
    expect(rotuloDuracao(60)).toBe('1h')
    expect(rotuloDuracao(75)).toBe('1h15')
    expect(rotuloDuracao(70)).toBe('1h10')
    expect(rotuloDuracao(0)).toBe('—')
  })
})

describe('opcoesDuracao', () => {
  it('lista padrão sem repetir a duração atual', () => {
    expect(opcoesDuracao(30)).toEqual([15, 30, 45, 60, 75, 90, 120, 150, 180])
  })

  it('inclui a duração atual fora da lista, em ordem', () => {
    expect(opcoesDuracao(70)).toEqual([15, 30, 45, 60, 70, 75, 90, 120, 150, 180])
  })

  it('com limite, tira as durações que passariam da meia-noite (mas mantém a atual)', () => {
    expect(opcoesDuracao(30, 120)).toEqual([15, 30, 45, 60, 75, 90, 120])
    expect(opcoesDuracao(150, 90)).toEqual([15, 30, 45, 60, 75, 90, 150])
  })

  it('duração 0 não entra na lista', () => {
    expect(opcoesDuracao(0)).toEqual([15, 30, 45, 60, 75, 90, 120, 150, 180])
  })
})

describe('fimAoMudarInicio', () => {
  it('mantém a duração da consulta, para a frente e para trás', () => {
    expect(fimAoMudarInicio('17:00', { duracao: 60, fimManual: null })).toBe('18:00')
    expect(fimAoMudarInicio('08:15', { duracao: 70, fimManual: null })).toBe('09:25')
  })

  it('consulta sem duração (fim antes do início) passa a ter 30 minutos', () => {
    expect(fimAoMudarInicio('10:00', { duracao: 0, fimManual: null })).toBe('10:30')
  })

  it('não passa do fim do dia', () => {
    expect(fimAoMudarInicio('23:30', { duracao: 60, fimManual: null })).toBe('23:59')
  })

  it('passar por um horário perto da meia-noite não encurta a consulta', () => {
    const regra = { duracao: 60, fimManual: null }
    expect(fimAoMudarInicio('23:45', regra)).toBe('23:59')
    expect(fimAoMudarInicio('15:45', regra)).toBe('16:45')
  })

  it('fim escolhido à mão fica, enquanto vier depois do início', () => {
    const regra = regraAoMudarFim({ duracao: 60, fimManual: null }, '14:00', '17:30')
    expect(fimAoMudarInicio('17:00', regra)).toBe('17:30')
  })

  it('início depois do fim escolhido à mão: volta a valer a duração', () => {
    const regra = regraAoMudarFim({ duracao: 60, fimManual: null }, '14:00', '14:45')
    expect(fimAoMudarInicio('16:00', regra)).toBe('16:45')
  })

  it('fim à mão antes do início não apaga a duração que a consulta tinha', () => {
    const regra = regraAoMudarFim({ duracao: 60, fimManual: null }, '14:00', '11:00')
    expect(fimAoMudarInicio('10:00', regra)).toBe('11:00')
    expect(fimAoMudarInicio('12:00', regra)).toBe('13:00')
  })

  it('depois de acertar fim e início à mão, remarcar de novo mantém a duração que está na tela', () => {
    const aMao = regraAoMudarFim({ duracao: 60, fimManual: null }, '15:00', '17:30')
    const regra = regraAoAbrirInicio(aMao, '17:00', '17:30')
    expect(fimAoMudarInicio('18:00', regra)).toBe('18:30')
    expect(regraAoAbrirInicio(regra, '18:00', '18:30')).toEqual({ duracao: 30, fimManual: null })
  })

  it('reabrir o início depois do limite das 23:59 recupera a duração da consulta', () => {
    const regra = regraAoAbrirInicio({ duracao: 60, fimManual: null }, '23:45', '23:59')
    expect(fimAoMudarInicio('15:00', regra)).toBe('16:00')
  })
})

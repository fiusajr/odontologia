// Título e descrição de cada vídeo da Série B, para copiar no YouTube (videos/publicar-b.md).
// Pura; testada em tests/videos/publicar.test.ts.

export function textoPublicacao(roteiros, config) {
  const blocos = roteiros.filter((r) => r.serie === 'B').map((r) => [
    `## ${r.id}-deitado.mp4`,
    '',
    'Título:',
    '```',
    `${r.tituloAjuda} | ${config.nome}`,
    '```',
    'Descrição:',
    '```',
    r.descricao,
    '',
    config.credito,
    'Licença: https://creativecommons.org/licenses/by/4.0/',
    '```',
    'Visibilidade: Não listado',
  ].join('\n'))
  return [
    '# Vídeos para publicar no YouTube (Série B)',
    '',
    'Envie cada arquivo com o título e a descrição abaixo. O crédito da música precisa ficar na descrição.',
    '',
    blocos.join('\n\n'),
    '',
  ].join('\n')
}

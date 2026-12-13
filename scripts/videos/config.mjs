// Configuração dos vídeos de demonstração (npm run videos).
// Troque aqui o contato do cartão final, o slogan, a voz ou a trilha; depois rode o comando de novo.

const CONFIG = {
  nome: 'Dental',
  slogan: 'Gestão odontológica com inteligência',
  contato: '[ contato a definir ]',
  // Fechamento da Série B (como usar). Vazio = a linha não aparece.
  contatoSuporte: '',
  // A trilha é CC BY 4.0: o crédito precisa aparecer no vídeo.
  credito: 'Música: Wholesome — Kevin MacLeod (incompetech.com), CC BY 4.0',
  voz: { nome: 'pt-BR-FranciscaNeural', taxa: '+5%' },
  trilha: {
    url: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Wholesome.mp3',
    arquivo: 'Wholesome.mp3',
  },
  // Volume da trilha: na Série B o foco é a explicação.
  series: { A: { volume: 0.5 }, B: { volume: 0.3 } },
}

export default CONFIG

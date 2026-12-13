// npm run videos [id...] [--modo=deitado|em-pe] [--serie=A|B]
// Grava os vídeos de demonstração com a Clínica Demonstração. Pré-requisitos e passo a passo: README,
// seção "Vídeos de demonstração". Precisa do servidor de produção local (npx next build && npx next start).

import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { parseEnv } from 'node:util'
import { lerAmbiente } from '../manual/util.mjs'
import { ROTEIROS } from './roteiros/index.mjs'
import { lerArgumentos, planoExecucao, resumirExecucao, variaveisFaltando } from './execucao.mjs'
import { clienteDemo } from './preparar.mjs'
import { gravar, extrairConferencia } from './motor.mjs'
import { textoPublicacao } from './publicar.mjs'
import CONFIG from './config.mjs'

const RAIZ = path.resolve(import.meta.dirname, '../..')
const DIR_SAIDA = path.join(RAIZ, 'videos')
const ARQ_ENV = path.join(RAIZ, '.env.local')

function falhar(msg) {
  console.error(`\n✖ ${msg}\n`)
  process.exit(1)
}

/** Relê o .env.local (o npm run demo troca a senha e o link do orçamento). */
function recarregarEnv() {
  Object.assign(process.env, parseEnv(fs.readFileSync(ARQ_ENV, 'utf8')))
}

let plano
try {
  const { ids, modo, serie } = lerArgumentos(process.argv.slice(2))
  plano = planoExecucao(ROTEIROS, ids, modo ? [modo] : null, { serie })
} catch (e) { falhar(e.message) }

const faltando = variaveisFaltando(ROTEIROS, plano, process.env)
if (faltando.length) falhar(`Adicione ${faltando.join(', ')} ao .env.local e reinicie o servidor (npx next start).`)

let amb
try { amb = lerAmbiente(process.env) } catch (e) { falhar(e.message) }
const resp = await fetch(`${amb.url}/login`).catch(() => null)
if (!resp?.ok) falhar(`O sistema não respondeu em ${amb.url}. Suba o servidor de produção: npx next build && npx next start -p 3000 (não use npm run dev).`)

fs.mkdirSync(DIR_SAIDA, { recursive: true })
const resultados = []
for (const p of plano) {
  const roteiro = ROTEIROS.find((r) => r.id === p.id)
  console.log(`\n▶ ${p.id} (${p.modo})`)
  try {
    if (p.resetarDemo) {
      execSync('npm run demo', { cwd: RAIZ, stdio: ['ignore', 'ignore', 'inherit'] })
      recarregarEnv()
    }
    const { url, email, senha } = lerAmbiente(process.env)
    const { db, clinicId } = await clienteDemo(process.env)
    const arquivo = await gravar(roteiro, p.modo, {
      url, email, senha, db, clinicId, env: process.env,
      dirSaida: DIR_SAIDA, dirCache: path.join(DIR_SAIDA, '.cache'),
    })
    extrairConferencia(arquivo, path.join(DIR_SAIDA, 'conferencia'))
    console.log(`  ✓ ${path.relative(RAIZ, arquivo)}`)
    resultados.push({ ...p, arquivo })
  } catch (e) {
    console.log(`  ✖ ${e.message}`)
    resultados.push({ ...p, erro: e.message.replace(`${p.id} (${p.modo}), `, '') })
  }
}

if (resultados.some((x) => x.arquivo && ROTEIROS.find((r) => r.id === x.id).serie === 'B')) {
  fs.writeFileSync(path.join(DIR_SAIDA, 'publicar-b.md'), textoPublicacao(ROTEIROS, CONFIG))
}

const { texto, falhou } = resumirExecucao(resultados)
console.log(`\n${texto}`)
if (falhou) process.exit(1)

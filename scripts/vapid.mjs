// Создаёт пару ключей VAPID для напоминаний. Ключи печатаются только в терминал и в .dev.vars (он в .gitignore).
// Использование: npm run vapid            — показать команды для wrangler secret put
//                npm run vapid -- --local — дописать ключи в .dev.vars для локального запуска
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

const b64u = (buf) => Buffer.from(buf).toString('base64url')
const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const publicKey = b64u(await crypto.subtle.exportKey('raw', kp.publicKey))
const privateJwk = JSON.stringify(await crypto.subtle.exportKey('jwk', kp.privateKey))

if (process.argv.includes('--local')) {
  const current = existsSync('.dev.vars') ? readFileSync('.dev.vars', 'utf8') : ''
  if (current.includes('VAPID_PUBLIC_KEY')) {
    console.log('В .dev.vars ключи уже есть.')
  } else {
    appendFileSync('.dev.vars', `${current && !current.endsWith('\n') ? '\n' : ''}VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_JWK=${privateJwk}\n`)
    console.log('Ключи дописаны в .dev.vars.')
  }
} else {
  console.log('Выполните две команды и вставьте значения, когда wrangler попросит:\n')
  console.log('npx wrangler secret put VAPID_PUBLIC_KEY')
  console.log(publicKey, '\n')
  console.log('npx wrangler secret put VAPID_PRIVATE_JWK')
  console.log(privateJwk, '\n')
  console.log('Закрытый ключ никуда больше не сохраняйте. Если ключи сменить, устройства нужно подписать заново.')
}

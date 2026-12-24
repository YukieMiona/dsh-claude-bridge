// A stand-in for Cloudflare's trace page and for an HTTP proxy, both on the
// loopback interface. No test of the region check asks a host outside it.
import { createServer as createHttpServer, type Server } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { connect, type AddressInfo, type LookupFunction, type Socket } from 'node:net'
import type { TLSSocket } from 'node:tls'
import type { TraceEndpoint } from '../src/region-gate.ts'

// Self-signed, made for this file alone, for the name `trace.test`.
const KEY = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgayG4WTZt7N/lrVfq
w+IJMKHvL1Ady5ZaFaWZ4Yp/K6ehRANCAARYPdyHqUe8UUB3FaMZozGV09WwLeuE
Bbz27dFo1t1lBiawuLQTTUH/jRCdgKDa6GN3qUTcRdZ/gCalYWgQxU0G
-----END PRIVATE KEY-----
`
export const CERT = `-----BEGIN CERTIFICATE-----
MIIBvTCCAWOgAwIBAgIUKa4S86JUsMOefuJeA68Bh4mLLMQwCgYIKoZIzj0EAwIw
FTETMBEGA1UEAwwKdHJhY2UudGVzdDAgFw0yNjEyMjQxODQzMjRaGA8yMTI2MTEz
MDE4NDMyNFowFTETMBEGA1UEAwwKdHJhY2UudGVzdDBZMBMGByqGSM49AgEGCCqG
SM49AwEHA0IABFg93IepR7xRQHcVoxmjMZXT1bAt64QFvPbt0WjW3WUGJrC4tBNN
Qf+NEJ2AoNroY3epRNxF1n+AJqVhaBDFTQajgY4wgYswHQYDVR0OBBYEFPWuo5lQ
fYNVUCyW144PAaYsLgtaMB8GA1UdIwQYMBaAFPWuo5lQfYNVUCyW144PAaYsLgta
MA8GA1UdEwEB/wQFMAMBAf8wOAYDVR0RBDEwL4IKdHJhY2UudGVzdIIJbG9jYWxo
b3N0hwR/AAABhxAAAAAAAAAAAAAAAAAAAAABMAoGCCqGSM49BAMCA0gAMEUCIGgw
0nR4ljQhrXpAdkI99zNf7Oz3FIwrakmo53L247HpAiEAn7o5+048o64fa8caSVox
Cbafw4KmurV+pxXANEk8PRg=
-----END CERTIFICATE-----
`

/** What one request is answered: a region code, a whole response, or nothing. */
export type TraceAnswer = string | { readonly status: number; readonly body: string } | 'hang'

/** Every name resolves to the loopback address of the family asked for. */
const loopback: LookupFunction = (_host, options, callback) => {
  const family = options.family === 6 ? 6 : 4
  const address = family === 6 ? '::1' : '127.0.0.1'
  if (options.all === true) callback(null, [{ address, family }])
  else callback(null, address, family)
}

const servers: Server[] = []
const sockets = new Set<Socket>()

function listen(server: Server, port: number, host: string): Promise<number> {
  servers.push(server)
  server.on('connection', socket => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => { resolve((server.address() as AddressInfo).port) })
  })
}

export async function closeTraceServers(): Promise<void> {
  for (const socket of sockets) socket.destroy()
  await Promise.all(servers.splice(0).map(server => new Promise(done => { server.close(done) })))
}

export async function traceServer(options: { readonly ipv4?: boolean; readonly ipv6?: boolean } = {}) {
  const state = {
    /** The answer to each request, from the family it came over. */
    answer: (_family: 4 | 6): TraceAnswer => 'US',
    asked: [] as (4 | 6)[],
  }
  const serve = (family: 4 | 6) => createHttpsServer({ key: KEY, cert: CERT }, (request, response) => {
    state.asked.push(family)
    const answer = request.url === '/cdn-cgi/trace' ? state.answer(family) : { status: 404, body: '' }
    if (answer === 'hang') return
    const { status, body } = typeof answer === 'string' ? { status: 200, body: `fl=1\nh=trace.test\nloc=${answer}\ntls=TLSv1.3\n` } : answer
    response.writeHead(status, { 'content-type': 'text/plain' })
    response.end(body)
  })
  let port = 0
  if (options.ipv4 !== false) port = await listen(serve(4), 0, '127.0.0.1')
  if (options.ipv6 !== false) port = await listen(serve(6), port, '::1')
  const endpoint: TraceEndpoint = { host: 'trace.test', port, ca: CERT, lookup: loopback }
  return Object.assign(state, { port, endpoint })
}

/** An HTTP proxy that opens every tunnel to the trace server at `port`. With
 *  `secure`, it is reached over TLS. */
export async function proxyServer(port: number, credentials?: string, secure = false) {
  const state = {
    targets: [] as string[],
    /** The name that each TLS client asked for. */
    serverNames: [] as (string | undefined)[],
  }
  const server = secure ? createHttpsServer({ key: KEY, cert: CERT }) : createHttpServer()
  server.on('secureConnection', (socket: TLSSocket) => { state.serverNames.push(typeof socket.servername === 'string' ? socket.servername : undefined) })
  server.on('connect', (request, client: Socket) => {
    client.on('error', () => {})
    state.targets.push(request.url ?? '')
    const expected = credentials === undefined ? undefined : `Basic ${Buffer.from(credentials).toString('base64')}`
    if (expected !== undefined && request.headers['proxy-authorization'] !== expected) {
      client.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n')
      return
    }
    const upstream = connect(port, '127.0.0.1', () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      upstream.pipe(client)
      client.pipe(upstream)
    })
    sockets.add(upstream)
    upstream.on('error', () => client.destroy())
    client.on('close', () => upstream.destroy())
  })
  const address = `127.0.0.1:${String(await listen(server, 0, '127.0.0.1'))}`
  return Object.assign(state, { address })
}

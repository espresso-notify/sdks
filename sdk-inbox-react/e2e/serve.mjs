// A static server for the test page. Any other path answers a small page, so a click on a link has somewhere to land.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = join(resolve(dirname(fileURLToPath(import.meta.url))), '.build')
const port = Number(process.env.INBOX_E2E_PORT || 4391)
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }

createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const file = path === '/demo.js' || path === '/styles.css' ? path : null
  if (file) {
    res.writeHead(200, { 'content-type': types[file.slice(file.lastIndexOf('.'))] })
    res.end(readFileSync(join(dir, file)))
  } else if (path.startsWith('/img/')) {
    res.writeHead(200, { 'content-type': 'image/svg+xml' })
    res.end('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#8aacff"/><circle cx="48" cy="48" r="24" fill="#fff"/></svg>')
  } else if (path.startsWith('/orders/')) {
    res.writeHead(200, { 'content-type': 'text/html' })
    res.end(`<!doctype html><title>Order</title><h1 id="landed">Order ${path.slice(8)}</h1>`)
  } else {
    res.writeHead(200, { 'content-type': 'text/html' })
    res.end(readFileSync(join(dir, 'index.html')))
  }
}).listen(port, '127.0.0.1')

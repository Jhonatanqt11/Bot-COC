import { spawn } from 'node:child_process'
const run = (args) => spawn(process.execPath, args, { stdio: 'inherit' })
const kids = [run(['server/index.mjs']), run(['node_modules/vite/bin/vite.js', '--host'])]
const stop = () => { kids.forEach((k) => k.kill()); process.exit() }
process.on('SIGINT', stop); process.on('SIGTERM', stop)
kids.forEach((k) => k.on('exit', stop))

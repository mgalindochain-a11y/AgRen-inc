import { defineConfig } from 'vite'
import { nativeLedger } from './scripts/ledger-service.js'

export default defineConfig({
  plugins: [nativeLedger()],
  server: {
    host: '127.0.0.1',
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.streamlit/secrets.toml', '**/*.{db,sqlite,sqlite3}', '**/*.{db,sqlite,sqlite3}-{wal,shm,journal}', '**/data/**'] },
  },
})

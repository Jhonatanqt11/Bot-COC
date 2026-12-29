export function num(n: number) {
  if (n < 10_000) return Math.round(n).toLocaleString('es-ES')
  const [v, s] = n < 1e6 ? [n / 1e3, ' k'] : n < 1e9 ? [n / 1e6, ' M'] : [n / 1e9, ' MM']
  return v.toLocaleString('es-ES', { maximumFractionDigits: v < 100 ? 1 : 0 }) + s
}
export function dur(sec: number) {
  if (sec <= 0) return 'Al instante'
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60)
  if (d >= 100) return `${d} d`
  if (d) return h ? `${d} d ${h} h` : `${d} d`
  if (h) return m ? `${h} h ${m} min` : `${h} h`
  return m ? `${m} min` : `${Math.ceil(sec)} s`
}
export const date = (ms: number) => new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
export const dateTime = (ms: number) => new Date(ms).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f.]/g, '')

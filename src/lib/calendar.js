export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
export const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

// Data no formato do banco (AAAA-MM-DD), sempre pelo dia local, sem trocar de dia por causa do fuso.
export function toKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function monthCells(cursor) {
  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const cells = Array(new Date(year, month, 1).getDay()).fill(null)
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  for (let day = 1; day <= daysInMonth; day++) cells.push(new Date(year, month, day))
  while (cells.length % 7) cells.push(null)
  return cells
}

// Só valem as datas de hoje em diante, em dias da semana que o anfitrião atende.
export function validOccupiedDates(dates, availableDays, now = new Date()) {
  const today = toKey(now)
  const weekdays = new Set((availableDays || []).map(Number))
  return [...new Set(Array.isArray(dates) ? dates : [])].filter(key => {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key) || key < today) return false
    const [year, month, day] = key.split('-').map(Number)
    const date = new Date(year, month - 1, day)
    return toKey(date) === key && weekdays.has(date.getDay())
  }).sort()
}

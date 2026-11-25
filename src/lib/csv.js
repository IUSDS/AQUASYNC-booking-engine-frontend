/**
 * CSV export.
 *
 * Cells that begin with = + - @ or a control character are prefixed with an
 * apostrophe so a spreadsheet opens them as text rather than evaluating them —
 * a guest name is not allowed to become a formula. A BOM leads the file so
 * Excel reads it as UTF-8 and "Liam O’Connor" survives the round trip.
 *
 * @param {(string | number)[][]} rows
 */
export function toCsv(rows) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value ?? '').replace(/^[=+\-@\t\r]/, "'$&")
          return `"${text.replace(/"/g, '""')}"`
        })
        .join(','),
    )
    .join('\r\n')
}

/**
 * @param {string} filename
 * @param {(string | number)[][]} rows
 */
export function downloadCsv(filename, rows) {
  const blob = new Blob(['﻿' + toCsv(rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

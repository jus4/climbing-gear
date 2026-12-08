export function formatMoney(
  amountInMinorUnits: number | null,
  currency = 'EUR',
): string {
  if (amountInMinorUnits === null) {
    return 'No price yet'
  }

  try {
    return new Intl.NumberFormat('en-IE', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amountInMinorUnits / 100)
  } catch {
    return `${(amountInMinorUnits / 100).toFixed(2)} ${currency}`
  }
}

export function formatMoneyRange(
  min: number | null,
  max: number | null,
  currency = 'EUR',
): string {
  if (min === null) {
    return formatMoney(null, currency)
  }

  if (max === null || max === min) {
    return formatMoney(min, currency)
  }

  return `${formatMoney(min, currency)} – ${formatMoney(max, currency)}`
}

export function formatDate(value: string): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return 'Unknown'
  }

  return new Intl.DateTimeFormat('en-IE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function humanizeSlug(value: string): string {
  return value
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function productInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message
  }

  if (typeof error === 'string' && error) {
    return error
  }

  return 'The external catalog service did not respond. Please try again.'
}

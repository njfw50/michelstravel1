import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/* White-label: nome de fornecedor/companhia de teste nunca aparece
   ao cliente; a oferta de teste segue sinalizada pelo selo próprio. */
export function displayAirlineName(name?: string | null): string {
  if (!name) return "Michel's Travel"
  return /duffel|nuitee|expedia|taap/i.test(name) ? "Michel's Travel" : name
}

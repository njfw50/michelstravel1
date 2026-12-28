/**
 * Prova de hóspede da reserva (referência + e-mail de contato).
 *
 * O servidor só entrega/mexe numa reserva para o dono logado, admin
 * ou quem apresenta referência+e-mail. No checkout de hóspede, a
 * prova nasce na criação da reserva e fica no sessionStorage da aba
 * (sobrevive ao redirect do Stripe, não vai para a URL nem para
 * logs) para a página de confirmação conseguir ler a própria reserva.
 */
export interface BookingProof {
  bookingId: string;
  referenceCode: string;
  contactEmail: string;
}

const KEY = "mt-booking-proof";

export function saveBookingProof(proof: {
  bookingId?: string | null;
  referenceCode?: string | null;
  contactEmail?: string | null;
}): void {
  if (!proof.bookingId || !proof.referenceCode || !proof.contactEmail) return;
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        bookingId: String(proof.bookingId),
        referenceCode: proof.referenceCode,
        contactEmail: proof.contactEmail,
      } satisfies BookingProof),
    );
  } catch {
    // sessionStorage indisponível: dono logado segue pela sessão;
    // hóspede usa a consulta por referência+e-mail em Minhas Viagens.
  }
}

export function loadBookingProof(bookingId: string): BookingProof | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BookingProof;
    if (parsed.bookingId !== bookingId || !parsed.referenceCode || !parsed.contactEmail) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

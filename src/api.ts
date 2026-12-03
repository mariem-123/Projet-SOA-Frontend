import type { Client, ClientInput, Invoice, Reservation, ReservationInput, Room, RoomType } from './models';

type RoomFilters = {
  checkIn: string;
  checkOut: string;
  type: RoomType | '';
  minCapacity: number;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new Error('Impossible de joindre le serveur. Vérifiez que Docker Compose est démarré.');
  }

  if (!response.ok) {
    let message: string;
    try {
      const body: { message?: string; error?: string } = await response.json();
      message = body.message || body.error || `La requête a échoué (HTTP ${response.status}).`;
    } catch {
      message = response.status === 429
        ? 'Trop de requêtes. Patientez quelques instants avant de réessayer.'
        : `La requête a échoué (HTTP ${response.status}).`;
    }
    if (response.status === 429) message = 'Trop de requêtes. Patientez quelques instants avant de réessayer.';
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export const hotelApi = {
  getAvailableRooms(filters: RoomFilters): Promise<Room[]> {
    const params = new URLSearchParams({
      checkIn: filters.checkIn,
      checkOut: filters.checkOut,
      minCapacity: String(filters.minCapacity),
    });
    if (filters.type) params.set('type', filters.type);
    return request<Room[]>(`/rooms/available?${params}`);
  },
  createClient(input: ClientInput): Promise<Client> {
    return request<Client>('/clients', { method: 'POST', body: JSON.stringify(input) });
  },
  getClient(clientId: string): Promise<Client> {
    return request<Client>(`/clients/${encodeURIComponent(clientId)}`);
  },
  getClientReservations(clientId: string): Promise<Reservation[]> {
    return request<Reservation[]>(`/clients/${encodeURIComponent(clientId)}/reservations`);
  },
  createReservation(input: ReservationInput): Promise<Reservation> {
    return request<Reservation>('/reservations', { method: 'POST', body: JSON.stringify(input) });
  },
  confirmReservation(id: string): Promise<Reservation> {
    return request<Reservation>(`/reservations/${encodeURIComponent(id)}/confirm`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  cancelReservation(id: string): Promise<Reservation> {
    return request<Reservation>(`/reservations/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  getInvoice(id: string): Promise<Invoice> {
    return request<Invoice>(`/reservations/${encodeURIComponent(id)}/invoice`);
  },
};

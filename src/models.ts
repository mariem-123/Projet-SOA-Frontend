export type RoomType = 'SIMPLE' | 'DOUBLE' | 'SUITE';
export type ReservationStatus = 'CREEE' | 'CONFIRMEE' | 'ANNULEE';
export type InvoiceStatus = 'EN_ATTENTE' | 'EMISE' | 'PAYEE';

export interface Room {
  id: string;
  number: string;
  type: RoomType;
  capacity: number;
  pricePerNight: number;
}

export interface Client {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
}

export interface ClientInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
}

export interface Reservation {
  id: string;
  clientId: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  status: ReservationStatus;
  totalPrice: number;
  invoiceStatus?: InvoiceStatus;
  createdAt?: string;
}

export interface ReservationInput {
  clientId: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
}

export interface Invoice {
  invoiceId: string;
  reservationId: string;
  amountHT: number;
  tva: number;
  amountTTC: number;
  issueDate: string;
  status: InvoiceStatus;
}

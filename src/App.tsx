import { useMemo, useState, type FormEvent } from 'react';
import { Badge, Button, Heading, Input } from '@chakra-ui/react';
import { hotelApi } from './api';
import type { Client, Invoice, Reservation, ReservationStatus, Room, RoomType } from './models';

type View = 'dashboard' | 'booking';
type Notice = { kind: 'success' | 'error'; text: string };
type BookingForm = {
  checkIn: string;
  checkOut: string;
  type: RoomType | '';
  minCapacity: number;
  existingClientId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
};

const initialBooking: BookingForm = {
  checkIn: '',
  checkOut: '',
  type: '',
  minCapacity: 1,
  existingClientId: '',
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
};

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue. Réessayez.';
}

function displayDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function shortId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

function statusLabel(status: ReservationStatus): string {
  return { CREEE: 'À confirmer', CONFIRMEE: 'Confirmée', ANNULEE: 'Annulée' }[status];
}

function invoiceStatusLabel(status: string | undefined): string {
  if (status === 'EMISE') return 'Émise';
  if (status === 'PAYEE') return 'Payée';
  if (status === 'EN_ATTENTE') return 'En attente';
  return '—';
}

function roomTypeLabel(type: RoomType): string {
  return { SIMPLE: 'Simple', DOUBLE: 'Double', SUITE: 'Suite' }[type];
}

function euro(value: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(value);
}

function App() {
  const [view, setView] = useState<View>('dashboard');
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [clientIdInput, setClientIdInput] = useState('');
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [booking, setBooking] = useState<BookingForm>(initialBooking);

  const nights = useMemo(() => {
    if (!booking.checkIn || !booking.checkOut) return 0;
    return Math.max(0, Math.round(
      (new Date(`${booking.checkOut}T00:00:00`).getTime() - new Date(`${booking.checkIn}T00:00:00`).getTime()) / 86_400_000,
    ));
  }, [booking.checkIn, booking.checkOut]);
  const confirmedCount = reservations.filter(({ status }) => status === 'CONFIRMEE').length;
  const pendingCount = reservations.filter(({ status }) => status === 'CREEE').length;
  const todayLabel = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
  }).toLocaleUpperCase('fr-FR');

  function navigate(nextView: View) {
    setView(nextView);
    setNotice(null);
  }

  async function loadClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = clientIdInput.trim();
    if (!id) {
      setNotice({ kind: 'error', text: 'Renseignez l’identifiant UUID du client.' });
      return;
    }

    setBusy(true);
    setNotice(null);
    setInvoice(null);
    try {
      const loadedClient = await hotelApi.getClient(id);
      setClient(loadedClient);
      setClientIdInput(loadedClient.id);
      setReservations(await hotelApi.getClientReservations(loadedClient.id));
    } catch (error) {
      setNotice({ kind: 'error', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function searchRooms(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!booking.checkIn || !booking.checkOut || booking.checkOut <= booking.checkIn) {
      setNotice({ kind: 'error', text: 'La date de départ doit être postérieure à la date d’arrivée.' });
      return;
    }

    setSearching(true);
    setSearched(true);
    setSelectedRoom(null);
    setRooms([]);
    setNotice(null);
    try {
      setRooms(await hotelApi.getAvailableRooms(booking));
    } catch (error) {
      setNotice({ kind: 'error', text: errorText(error) });
    } finally {
      setSearching(false);
    }
  }

  async function createBooking() {
    if (!selectedRoom) {
      setNotice({ kind: 'error', text: 'Sélectionnez une chambre avant de continuer.' });
      return;
    }
    if (nights < 1) {
      setNotice({ kind: 'error', text: 'Vérifiez les dates du séjour avant de continuer.' });
      return;
    }
    const existingId = booking.existingClientId.trim();
    if (!existingId && (!booking.firstName.trim() || !booking.lastName.trim() || !booking.email.trim())) {
      setNotice({ kind: 'error', text: 'Renseignez le prénom, le nom et l’adresse e-mail du voyageur.' });
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const loadedClient = existingId
        ? await hotelApi.getClient(existingId)
        : await hotelApi.createClient({
            firstName: booking.firstName.trim(),
            lastName: booking.lastName.trim(),
            email: booking.email.trim(),
            phone: booking.phone.trim() || undefined,
          });
      if (client?.id !== loadedClient.id) setReservations([]);
      setClient(loadedClient);
      setClientIdInput(loadedClient.id);
      setBooking((form) => ({ ...form, existingClientId: loadedClient.id }));

      const created = await hotelApi.createReservation({
        clientId: loadedClient.id,
        roomId: selectedRoom.id,
        checkIn: booking.checkIn,
        checkOut: booking.checkOut,
      });
      try {
        setReservations(await hotelApi.getClientReservations(loadedClient.id));
      } catch (error) {
        setReservations([created]);
        setNotice({ kind: 'error', text: `Réservation créée, mais impossible d’actualiser l’historique : ${errorText(error)}` });
        setView('dashboard');
        return;
      }
      setInvoice(null);
      setView('dashboard');
      setNotice({ kind: 'success', text: 'La réservation a bien été créée. Vous pourrez la confirmer depuis le tableau de bord.' });
    } catch (error) {
      setNotice({ kind: 'error', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function confirmReservation(reservation: Reservation) {
    setBusy(true);
    try {
      const updated = await hotelApi.confirmReservation(reservation.id);
      setReservations((items) => items.map((item) => item.id === updated.id ? updated : item));
      setNotice({
        kind: 'success',
        text: updated.invoiceStatus === 'EN_ATTENTE'
          ? 'Séjour confirmé. La facture est en attente de disponibilité du service de facturation.'
          : 'Séjour confirmé et facture émise.',
      });
    } catch (error) {
      setNotice({ kind: 'error', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function cancelReservation(reservation: Reservation) {
    setBusy(true);
    try {
      const updated = await hotelApi.cancelReservation(reservation.id);
      setReservations((items) => items.map((item) => item.id === updated.id ? updated : item));
      setNotice({ kind: 'success', text: 'La réservation a été annulée.' });
    } catch (error) {
      setNotice({ kind: 'error', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  async function showInvoice(reservation: Reservation) {
    setBusy(true);
    try {
      setInvoice(await hotelApi.getInvoice(reservation.id));
      setNotice(null);
    } catch (error) {
      setNotice({ kind: 'error', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  function updateBooking<K extends keyof BookingForm>(key: K, value: BookingForm[K]) {
    setBooking((form) => ({ ...form, [key]: value }));
  }

  const guestIsExisting = booking.existingClientId.trim().length > 0;
  const roomNumber = (roomId: string) => rooms.find(({ id }) => id === roomId)?.number ?? shortId(roomId);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="Hôtelia, accueil" onClick={(event) => { event.preventDefault(); navigate('dashboard'); }}>
          <span className="brand-mark" aria-hidden="true">H</span>
          <span className="brand-copy"><strong>hôtelia</strong><small>ESPACE DE GESTION</small></span>
        </a>
        <div className="sidebar-label">MENU PRINCIPAL</div>
        <nav className="main-nav" aria-label="Navigation principale">
          <Button variant="plain" className={`nav-link ${view === 'dashboard' ? 'active' : ''}`} onClick={() => navigate('dashboard')}>
            <span className="nav-icon" aria-hidden="true">⌂</span><span>Vue d’ensemble</span>
          </Button>
          <Button variant="plain" className={`nav-link ${view === 'booking' ? 'active' : ''}`} onClick={() => navigate('booking')}>
            <span className="nav-icon" aria-hidden="true">＋</span><span>Nouvelle réservation</span>
          </Button>
        </nav>
        <div className="sidebar-spacer" />
        <div className="help-card">
          <span className="help-spark" aria-hidden="true">✦</span>
          <strong>Besoin d’un coup de main ?</strong>
          <p>Consultez la documentation de votre espace de réservation.</p>
          <a href="http://localhost:8081/swagger-ui.html" target="_blank" rel="noreferrer">Ouvrir la documentation <span aria-hidden="true">↗</span></a>
        </div>
        <div className="sidebar-footer">
          <span className="avatar avatar-small">H</span>
          <span><strong>Hôtelia</strong><small>Administration</small></span>
          <span className="footer-dots" aria-hidden="true">•••</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs"><span>Espace de gestion</span><span className="crumb-divider">/</span><strong>{view === 'booking' ? 'Nouvelle réservation' : 'Vue d’ensemble'}</strong></div>
          <div className="topbar-actions"><span className="system-status"><span className="status-dot" /> Espace hôtelier</span><span className="avatar">H</span></div>
        </header>

        <section className="page-content">
          {notice && (
            <div className={`notice ${notice.kind === 'error' ? 'notice-error' : ''}`} role="status">
              <span>{notice.kind === 'error' ? '!' : '✓'}</span>{notice.text}
              <Button variant="plain" aria-label="Fermer le message" onClick={() => setNotice(null)}>×</Button>
            </div>
          )}

          {view === 'dashboard' ? (
            <>
              <div className="page-heading">
                <div><p className="eyebrow">{todayLabel}</p><Heading as="h1">Ravi de vous retrouver<span className="heading-period">.</span></Heading><p className="page-subtitle">Voici ce qui se passe dans votre établissement aujourd’hui.</p></div>
                <Button className="button button-primary" onClick={() => navigate('booking')}><span aria-hidden="true">＋</span> Créer une réservation</Button>
              </div>

              <section className="welcome-banner" aria-label="Bienvenue">
                <div className="welcome-copy">
                  <span className="banner-kicker">L’ART DE RECEVOIR</span>
                  <Heading as="h2">Chaque séjour,<br />une belle histoire.</Heading>
                  <p>Gérez vos réservations et offrez à vos clients une expérience inoubliable.</p>
                  <Button className="button button-light" onClick={() => navigate('booking')}>Organiser un séjour <span aria-hidden="true">→</span></Button>
                </div>
                <div className="banner-art" aria-hidden="true">
                  <div className="sun-disc" /><div className="arch arch-back" />
                  <div className="arch arch-front"><div className="arch-window" /></div>
                  <div className="plant plant-one"><i /><i /><i /><i /></div>
                  <div className="plant plant-two"><i /><i /><i /></div>
                </div>
                <span className="banner-caption">VOTRE MAISON, LEUR ÉVASION</span>
              </section>

              <div className="stats-grid" aria-label="Statistiques des réservations">
                <article className="stat-card"><div className="stat-top"><span className="stat-icon icon-lilac">▤</span><span className="stat-label">Séjours suivis</span></div><strong className="stat-value">{reservations.length}</strong><span className="stat-caption">{client ? `Pour ${client.firstName} ${client.lastName}` : 'Chargez un client pour consulter ses séjours'}</span></article>
                <article className="stat-card"><div className="stat-top"><span className="stat-icon icon-green">✓</span><span className="stat-label">Confirmées</span></div><strong className="stat-value">{confirmedCount}</strong><span className="stat-caption">Séjours confirmés</span></article>
                <article className="stat-card"><div className="stat-top"><span className="stat-icon icon-peach">◷</span><span className="stat-label">En attente</span></div><strong className="stat-value">{pendingCount}</strong><span className="stat-caption">À confirmer</span></article>
              </div>

              <section className="section-card client-lookup">
                <div className="section-heading"><div><p className="eyebrow">ESPACE CLIENT</p><Heading as="h2">Retrouver un client</Heading></div><span className="section-icon" aria-hidden="true">⌕</span></div>
                <p className="section-description">Saisissez l’identifiant UUID d’un client pour consulter ses informations et ses réservations.</p>
                <form className="lookup-form" onSubmit={loadClient}>
                  <label className="sr-only" htmlFor="client-id">Identifiant UUID du client</label>
                  <Input id="client-id" value={clientIdInput} onChange={(event) => setClientIdInput(event.target.value)} placeholder="Ex. 8c5f…-…-…-…" autoComplete="off" />
                  <Button className="button button-dark" type="submit" disabled={busy}>{busy ? 'Chargement…' : 'Consulter le client'} <span aria-hidden="true">→</span></Button>
                </form>
                {client && <div className="client-summary"><span className="avatar avatar-client">{`${client.firstName.charAt(0)}${client.lastName.charAt(0)}`.toUpperCase()}</span><div><strong>{client.firstName} {client.lastName}</strong><span>{client.email}{client.phone ? ` · ${client.phone}` : ''}</span></div><span className="client-id">{client.id}</span></div>}
              </section>

              <section className="section-card reservations-card">
                <div className="section-heading reservation-heading"><div><p className="eyebrow">SUIVI DES SÉJOURS</p><Heading as="h2">Réservations récentes</Heading></div>{client && <Badge className="results-count">{reservations.length} résultat{reservations.length > 1 ? 's' : ''}</Badge>}</div>
                {!client ? (
                  <div className="empty-state"><span className="empty-illustration">✧</span><Heading as="h3">Vos réservations vous attendent</Heading><p>Retrouvez un client avec son UUID pour afficher ses séjours ici, ou créez une nouvelle réservation.</p><Button className="button button-outline" onClick={() => navigate('booking')}>Commencer une réservation</Button></div>
                ) : reservations.length === 0 ? (
                  <div className="empty-state compact-empty"><span className="empty-illustration">⌂</span><Heading as="h3">Aucun séjour pour le moment</Heading><p>Ce client n’a pas encore de réservation.</p></div>
                ) : (
                  <div className="table-wrap">
                    <table><thead><tr><th>SÉJOUR</th><th>DATES</th><th>MONTANT</th><th>STATUT</th><th>FACTURE</th><th><span className="sr-only">Actions</span></th></tr></thead>
                      <tbody>{reservations.map((reservation) => (
                        <tr key={reservation.id}>
                          <td><span className="room-name">Chambre {roomNumber(reservation.roomId)}</span><span className="cell-subtitle">Réf. {shortId(reservation.id)}</span></td>
                          <td><span>{displayDate(reservation.checkIn)}</span><span className="cell-subtitle">au {displayDate(reservation.checkOut)}</span></td>
                          <td className="price-cell">{euro(reservation.totalPrice)}</td>
                          <td><Badge className={`status-pill ${reservation.status === 'CONFIRMEE' ? 'status-confirmed' : ''} ${reservation.status === 'ANNULEE' ? 'status-cancelled' : ''}`}>{statusLabel(reservation.status)}</Badge></td>
                          <td><span className="invoice-status">{invoiceStatusLabel(reservation.invoiceStatus)}</span></td>
                          <td><div className="row-actions">
                            {reservation.status === 'CREEE' && <Button variant="plain" className="text-action" onClick={() => void confirmReservation(reservation)} disabled={busy}>Confirmer</Button>}
                            {reservation.status !== 'ANNULEE' && <Button variant="plain" className="icon-action" onClick={() => void cancelReservation(reservation)} disabled={busy} aria-label={`Annuler la réservation ${shortId(reservation.id)}`}>×</Button>}
                            {reservation.status === 'CONFIRMEE' && <Button variant="plain" className="icon-action" onClick={() => void showInvoice(reservation)} disabled={busy} aria-label={`Voir la facture ${shortId(reservation.id)}`}>↗</Button>}
                          </div></td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
              </section>

              {invoice && <section className="invoice-card" aria-live="polite"><div className="invoice-icon">▤</div><div className="invoice-copy"><p className="eyebrow">FACTURE {invoice.invoiceId}</p><Heading as="h2">Facture du séjour</Heading><span>Émise le {displayDate(invoice.issueDate)} · {invoiceStatusLabel(invoice.status)}</span></div><div className="invoice-total"><span>Total TTC</span><strong>{euro(invoice.amountTTC)}</strong></div><Button variant="plain" className="icon-action" aria-label="Fermer la facture" onClick={() => setInvoice(null)}>×</Button></section>}
            </>
          ) : (
            <>
              <div className="page-heading booking-page-heading"><div><p className="eyebrow">NOUVEAU SÉJOUR</p><Heading as="h1">Préparez leur arrivée<span className="heading-period">.</span></Heading><p className="page-subtitle">Quelques informations suffisent pour organiser un séjour mémorable.</p></div><Button className="button button-outline" onClick={() => navigate('dashboard')}><span aria-hidden="true">←</span> Retour au tableau de bord</Button></div>

              <div className="booking-layout">
                <section className="section-card booking-form-card">
                  <div className="form-step"><span>01</span><div><Heading as="h2">Les informations du séjour</Heading><p>Choisissez les dates et découvrez les chambres disponibles.</p></div></div>
                  <form onSubmit={searchRooms}>
                    <div className="form-grid">
                      <div className="field"><label htmlFor="check-in">Arrivée</label><Input id="check-in" type="date" value={booking.checkIn} onChange={(event) => updateBooking('checkIn', event.target.value)} required /></div>
                      <div className="field"><label htmlFor="check-out">Départ</label><Input id="check-out" type="date" value={booking.checkOut} onChange={(event) => updateBooking('checkOut', event.target.value)} required /></div>
                      <div className="field"><label htmlFor="room-type">Type de chambre</label><select id="room-type" value={booking.type} onChange={(event) => updateBooking('type', event.target.value as RoomType | '')}><option value="">Tous les types</option><option value="SIMPLE">Chambre simple</option><option value="DOUBLE">Chambre double</option><option value="SUITE">Suite</option></select></div>
                      <div className="field"><label htmlFor="capacity">Nombre de voyageurs</label><select id="capacity" value={booking.minCapacity} onChange={(event) => updateBooking('minCapacity', Number(event.target.value))}><option value={1}>1 personne ou plus</option><option value={2}>2 personnes ou plus</option><option value={3}>3 personnes ou plus</option><option value={4}>4 personnes ou plus</option></select></div>
                    </div>
                    <Button className="button button-dark search-button" type="submit" disabled={searching}>{searching ? 'Recherche en cours…' : 'Rechercher les disponibilités'} <span aria-hidden="true">→</span></Button>
                  </form>

                  {searched && <div className="availability-results">
                    <div className="results-title"><div><p className="eyebrow">VOTRE SÉLECTION</p><Heading as="h3">Chambres disponibles</Heading></div><Badge className="results-count">{rooms.length} chambre{rooms.length > 1 ? 's' : ''}</Badge></div>
                    {rooms.length === 0 ? <div className="no-rooms"><span>⌕</span><p>Aucune chambre disponible pour ces critères. Essayez d’autres dates.</p></div> : <div className="room-list">{rooms.map((room) => <Button key={room.id} variant="plain" className={`room-option ${selectedRoom?.id === room.id ? 'room-selected' : ''}`} onClick={() => setSelectedRoom(room)}><span className="room-symbol">{room.type === 'SUITE' ? '✦' : '⌂'}</span><span className="room-details"><strong>Chambre {room.number}</strong><span>{roomTypeLabel(room.type)} · {room.capacity} voyageur{room.capacity > 1 ? 's' : ''}</span></span><span className="room-price"><strong>{euro(room.pricePerNight)}</strong><span>par nuit</span></span><span className="selection-check">{selectedRoom?.id === room.id ? '✓' : ''}</span></Button>)}</div>}
                  </div>}
                </section>

                <aside className="booking-aside">
                  <section className="section-card guest-card">
                    <div className="form-step"><span>02</span><div><Heading as="h2">Le voyageur</Heading><p>À qui préparons-nous ce séjour ?</p></div></div>
                    <div className="field existing-client-field"><label htmlFor="existing-client">UUID d’un client existant <span>FACULTATIF</span></label><Input id="existing-client" value={booking.existingClientId} onChange={(event) => updateBooking('existingClientId', event.target.value)} placeholder="Coller l’identifiant client" autoComplete="off" /></div>
                    <div className="field"><label htmlFor="first-name">Prénom</label><Input id="first-name" value={booking.firstName} onChange={(event) => updateBooking('firstName', event.target.value)} disabled={guestIsExisting} placeholder="Ex. Camille" autoComplete="given-name" /></div>
                    <div className="field"><label htmlFor="last-name">Nom</label><Input id="last-name" value={booking.lastName} onChange={(event) => updateBooking('lastName', event.target.value)} disabled={guestIsExisting} placeholder="Ex. Martin" autoComplete="family-name" /></div>
                    <div className="field"><label htmlFor="email">Adresse e-mail</label><Input id="email" type="email" value={booking.email} onChange={(event) => updateBooking('email', event.target.value)} disabled={guestIsExisting} placeholder="camille@exemple.fr" autoComplete="email" /></div>
                    <div className="field"><label htmlFor="phone">Téléphone <span>FACULTATIF</span></label><Input id="phone" type="tel" value={booking.phone} onChange={(event) => updateBooking('phone', event.target.value)} disabled={guestIsExisting} placeholder="+33 6 00 00 00 00" autoComplete="tel" /></div>
                  </section>

                  <section className="summary-card">
                    <p className="eyebrow">RÉCAPITULATIF</p><Heading as="h2">Votre réservation</Heading>
                    {selectedRoom ? <>
                      <div className="summary-room"><span className="room-symbol">⌂</span><div><strong>Chambre {selectedRoom.number}</strong><span>{roomTypeLabel(selectedRoom.type)}</span></div></div>
                      <div className="summary-line"><span>Dates</span><strong>{displayDate(booking.checkIn)} – {displayDate(booking.checkOut)}</strong></div>
                      <div className="summary-line"><span>Durée</span><strong>{nights} nuit{nights > 1 ? 's' : ''}</strong></div>
                      <div className="summary-line"><span>Prix par nuit</span><strong>{euro(selectedRoom.pricePerNight)}</strong></div>
                      <div className="summary-total"><span>Total estimé</span><strong>{euro(selectedRoom.pricePerNight * nights)}</strong></div>
                      <Button className="button button-primary full-button" onClick={() => void createBooking()} disabled={busy || nights < 1}>{busy ? 'Création en cours…' : 'Confirmer la réservation'} <span aria-hidden="true">→</span></Button>
                      <p className="summary-note">Le paiement sera à régler sur place.</p>
                    </> : <div className="summary-empty"><span>✧</span><p>Choisissez vos dates puis une chambre disponible pour voir le récapitulatif.</p></div>}
                  </section>
                </aside>
              </div>
            </>
          )}
          <footer className="page-footer"><span>© {new Date().getFullYear()} Hôtelia</span><span>Un accueil qui fait la différence.</span></footer>
        </section>
      </main>
    </div>
  );
}

export default App;

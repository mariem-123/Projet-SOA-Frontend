# Hôtelia — Frontend React

Interface responsive en français pour l’application de réservation hôtelière.

## Démarrage

1. Démarrez l’API et ses services depuis la racine du projet :

   ```powershell
   docker compose up --build
   ```

2. Dans ce dossier, installez les dépendances et démarrez le frontend React :

   ```powershell
   npm install
   npm start
   ```

3. Ouvrez <http://localhost:5173>. Vite relaie `/api/**` vers l’API Gateway (`http://localhost:8080`).

## Fonctionnalités

- Recherche de chambres disponibles par dates, type et capacité.
- Création de client et de réservation, ou réservation pour un client existant via son UUID.
- Consultation des réservations d’un client par UUID.
- Confirmation, annulation et consultation de facture.

L’API REST reste la source de vérité. Les réservations ne sont accessibles que par client, conformément aux endpoints exposés par le backend.

L’interface utilise Chakra UI v3 pour ses composants React.

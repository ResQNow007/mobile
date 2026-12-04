# Suivi GPS des secouristes : flux exact mobile → backend → carte

## Résumé en une phrase

Le téléphone **n’envoie pas sa position par WebSocket**. Il lit le GPS avec `expo-location`, puis envoie chaque relevé en **HTTP POST** au geolocation-service. Pour un secouriste en mission, le POST passe par `/api/v1/locations/stream` et est publié sur Kafka ; le backend incident-service transforme ensuite ces événements en mises à jour de mission et les pousse aux abonnés autorisés via la WebSocket `/api/v1/realtime`. La carte combine ces événements avec des lectures REST périodiques.

## 1. Quand le mobile démarre le suivi

Dans `HomeScreen.tsx` :

1. Au montage, l’écran demande la permission de localisation **au premier plan** et récupère une position immédiate (`requestPermission()` puis `fetchCurrentPosition()`).
2. Si le compte possède le rôle `RESPONDER` et que sa disponibilité backend vaut `true`, l’écran :
   - récupère une position fraîche ;
   - démarre `startTracking(15_000)` si le suivi n’est pas déjà actif.
3. Si le secouriste repasse indisponible, `stopTracking()` arrête l’abonnement GPS et le heartbeat.
4. Le suivi GPS est un `Location.watchPositionAsync` avec `Accuracy.High`, `timeInterval: 15_000` et `distanceInterval: 10` mètres. Un heartbeat toutes les 30 secondes redemande une position si aucun relevé n’a été poussé pendant les 30 dernières secondes.

Le code utilise le suivi **au premier plan** (`requestForegroundPermissionsAsync` / `watchPositionAsync`), pas un service GPS d’arrière-plan. Le nettoyage du hook retire le watcher et le heartbeat quand son composant est démonté.

L’identifiant de mission est déterminé dans `HomeScreen.tsx` : pour un secouriste, l’écran cherche dans les incidents proches un incident `IN_PROGRESS` où le secouriste figure parmi les répondants et n’est pas `WITHDRAWN`. L’identifiant trouvé est placé dans `activeIncidentIdRef` du hook `useLocation`. La décision de route est prise **au moment de chaque envoi** : si cet identifiant existe, le POST va vers `/stream`; sinon il va vers `/api/v1/locations`.

> Conséquence : une position immédiate peut partir sur la route normale avant que l’état des incidents proches ait identifié la mission. La route dépend de l’état local courant au moment du push.

## 2. Données GPS produites par le téléphone

`LocationService` lit dans Expo ces champs :

```ts
{
  latitude,
  longitude,
  accuracy,
  altitude,
  heading,
  speed,
  timestamp
}
```

Mais `useLocation.pushCoordinates()` ne transmet au backend que `latitude`, `longitude`, `accuracy`, et éventuellement `incidentId`. **`altitude`, `heading`, `speed` et le timestamp GPS du téléphone ne sont pas envoyés** par ces requêtes.

### Hors mission active : écriture REST directe

Requête :

```http
POST {EXPO_PUBLIC_API_URL ou https://api.tudume.me}/api/v1/locations
Authorization: Bearer <access-token>
Content-Type: application/json
Accept: application/json
X-Device-Id: <identifiant appareil>
X-Platform: <plateforme>
X-Device-Name: <nom appareil>
```

Corps exact :

```json
{
  "latitude": 48.8566,
  "longitude": 2.3522,
  "accuracy": 8.4
}
```

`incidentId` n’est pas ajouté lorsqu’il n’y a pas de mission active.

### Mission active : envoi asynchrone

Requête :

```http
POST {EXPO_PUBLIC_API_URL ou https://api.tudume.me}/api/v1/locations/stream
Authorization: Bearer <access-token>
Content-Type: application/json
Accept: application/json
X-Device-Id: <identifiant appareil>
X-Platform: <plateforme>
X-Device-Name: <nom appareil>
```

Corps exact :

```json
{
  "latitude": 48.8566,
  "longitude": 2.3522,
  "accuracy": 8.4,
  "incidentId": "UUID-DE-L-INCIDENT"
}
```

Les valeurs sont des exemples : les coordonnées et la précision viennent du relevé GPS, l’identifiant est celui de la mission active trouvée par l’app. Axios ajoute les headers d’authentification/appareil à toutes ces requêtes ; l’API geolocation exige un utilisateur authentifié. Le serveur identifie l’utilisateur avec le JWT (`@AuthenticationPrincipal UUID userId`), **pas avec un `userId` fourni dans le JSON**.

## 3. Ce que fait le geolocation-service avec ces deux POST

Le contrat serveur `LocationUpdateRequest` exige :

- `latitude` : non nul, entre -90 et 90 ;
- `longitude` : non nul, entre -180 et 180 ;
- `accuracy` : non nulle et positive ou égale à zéro ;
- `incidentId` : UUID facultatif.

Les deux routes construisent un événement GPS contenant l’identité tirée du JWT, les trois valeurs reçues, un timestamp généré côté serveur (`Instant.now()`) et l’`incidentId` facultatif :

```json
{
  "userId": "UUID-DU-SECOURISTE",
  "latitude": 48.8566,
  "longitude": 2.3522,
  "accuracy": 8.4,
  "timestamp": "2026-12-04T01:11:50Z",
  "incidentId": "UUID-DE-L-INCIDENT"
}
```

Le timestamp ci-dessus est celui de réception/traitement backend, **pas** le `location.timestamp` d’Expo.

| Route | Traitement HTTP/backend | Réponse |
|---|---|---|
| `POST /api/v1/locations` | Écrit immédiatement la dernière position dans `user_locations`, puis publie également l’événement GPS sur Kafka. | `200 OK`, avec `{ userId, latitude, longitude, accuracy, updatedAt }`. |
| `POST /api/v1/locations/stream` | Publie l’événement GPS sur Kafka sans écriture SQL synchrone dans cette méthode. | `202 Accepted`, sans corps. |

Le topic est `gps-locations`; la clé Kafka est le `userId`, pour conserver l’ordre d’un utilisateur dans une partition. L’envoi Kafka est asynchrone dans le code producteur : le `202` indique que le contrôleur a accepté le traitement, pas que les consommateurs ont fini d’écrire/traiter la position.

Deux consommateurs utilisent ce topic :

1. **geolocation-service / `GpsLocationConsumer`** : consomme les événements en batch et fait un upsert PostGIS dans `user_locations` (une position courante par utilisateur, avec précision et date de mise à jour). C’est ce stockage qui alimente les recherches de secouristes disponibles proches.
2. **incident-service / `MissionGpsConsumer`** : traite le mouvement de mission et le diffuse aux abonnés WebSocket (détails ci-dessous).

## 4. Persistance et recherche des secouristes disponibles

Le toggle de disponibilité est une requête distincte :

```http
PATCH /api/v1/responders/availability
Content-Type: application/json
```

```json
{ "available": true }
```

Elle met à jour `responder_availability`. Le GET initial est `GET /api/v1/responders/availability`. Ces routes sont réservées au rôle `RESPONDER`.

Pour afficher les secouristes libres, la carte appelle :

```http
GET /api/v1/locations/responders/nearby
    ?latitude=<latitude-de-la-carte>
    &longitude=<longitude-de-la-carte>
    &radiusKm=10
    &progressive=false
```

Le backend ne renvoie que les utilisateurs dont la disponibilité est vraie, dont la position est fraîche (âge maximum configuré : **90 secondes**) et qui sont dans le rayon demandé. La réponse contient notamment :

```json
{
  "radiusKm": 10.0,
  "responders": [
    {
      "responderId": "UUID-DU-SECOURISTE",
      "distanceMeters": 430.2,
      "latitude": 48.8566,
      "longitude": 2.3522
    }
  ]
}
```

La carte demande aussi les incidents proches, puis un snapshot `GET /api/v1/incidents/{incidentId}/tracking` pour chaque incident `IN_PROGRESS`. Ce snapshot contient le statut, la position mission la plus récente, sa date (`recordedAt`), la distance directe vers l’incident et la géométrie de route si disponible. Ces réponses REST servent à initialiser/réconcilier la carte.

## 5. Comment le déplacement d’un secouriste arrive sur la carte

Après publication Kafka, `MissionGpsConsumer` dans l’incident-service :

1. lit l’événement et vérifie les coordonnées ;
2. si `incidentId` est fourni, ne cherche que la mission de ce secouriste pour cet incident ; sinon cherche ses missions non terminées ;
3. ignore les missions terminées, les incidents qui ne sont pas `IN_PROGRESS`, les répondants `WITHDRAWN` et les timestamps en double ou antérieurs ;
4. met à jour la position/ précision/date et la séquence de mission, puis ajoute le point à la route ;
5. calcule la distance directe, la longueur de route et son GeoJSON ;
6. appelle `broadcastResponderLocationUpdated`.

La WebSocket est ouverte par `MapScreen.tsx` vers :

```text
wss://<hôte API>/api/v1/realtime
```

(ou `ws://` si l’URL API est HTTP). Le client récupère le JWT depuis le stockage et l’envoie dans un message applicatif après ouverture :

```json
{ "type": "AUTH", "token": "<access-token>" }
```

Après l’acquittement `AUTHENTICATED`, la carte envoie une souscription par incident suivi :

```json
{ "type": "SUBSCRIBE", "incidentId": "UUID-DE-L-INCIDENT" }
```

Le serveur vérifie l’accès à l’incident : administrateur, créateur de l’incident ou répondant affecté. Une souscription non autorisée est refusée. Quand un point de mission est traité, le backend diffuse aux abonnés de cet incident un événement de cette forme (champs optionnels omis s’ils sont absents) :

```json
{
  "type": "responder.location.updated",
  "eventId": "UUID-EVENEMENT",
  "sequence": 12,
  "incidentId": "UUID-DE-L-INCIDENT",
  "missionId": "UUID-DE-MISSION",
  "responderId": "UUID-DU-SECOURISTE",
  "status": "EN_ROUTE",
  "position": {
    "latitude": 48.8566,
    "longitude": 2.3522,
    "accuracy": 8.4,
    "recordedAt": "2026-12-04T01:11:50Z"
  },
  "distanceDirectMeters": 430.2,
  "routeGeoJson": {
    "type": "LineString",
    "coordinates": [[2.3522, 48.8566], [2.36, 48.86]]
  },
  "routeLengthMeters": 820.0
}
```

La carte met alors à jour le marqueur du répondant affecté et sa route. Le client WebSocket déduplique `eventId` et ignore les séquences déjà reçues. Le serveur émet aussi des `incident.updated`; l’app réagit en rechargeant ses données REST.

**Important :** la WebSocket est essentiellement un canal backend → carte. Le téléphone secouriste lui-même envoie ses positions par HTTP/Kafka. Et d’après le commentaire et le chargement de `MapScreen`, les secouristes disponibles/non affectés ne sont pas poussés par ces événements de mission : leur position est rafraîchie par des appels REST, notamment un rechargement carte toutes les 30 secondes quand l’écran est au premier plan et actif.

## 6. Autres envois de position (à ne pas confondre avec le suivi)

- Un SOS/incidence créé depuis `HomeScreen` passe par `POST /api/v1/incidents`, avec `latitude`, `longitude` et éventuellement `description` (pour le bouton SOS immédiat : `URGENCE SOS IMMÉDIATE`). C’est la position de création de l’incident ; ce n’est pas le flux GPS continu.
- Une ouverture/recentrage de la carte peut appeler `fetchCurrentPosition()`. Cette position est également envoyée via `/api/v1/locations` ou `/stream`, selon qu’un `incidentId` actif est défini dans **l’instance du hook concernée**.

## Fichiers vérifiés

- Mobile : `mobile/src/features/home/presentation/screens/HomeScreen.tsx`, `mobile/src/features/geolocation/hooks/useLocation.ts`, `mobile/src/features/geolocation/services/LocationService.ts`, `mobile/src/features/geolocation/apis/LocationApis.ts`, `mobile/src/core/services/ApiCLient.ts`, `mobile/src/core/constants/endpoints.ts`, `mobile/src/features/map/presentation/screens/MapScreen.tsx`, `mobile/src/features/incidents/services/RealtimeService.ts`.
- Backend geolocation : `backend/services/geolocation-service/src/main/java/com/resqnow/geolocation/controller/LocationController.java`, `service/GeolocationService.java`, `dto/request/LocationUpdateRequest.java`, `kafka/GpsLocationProducer.java`, `kafka/GpsLocationConsumer.java`, `repository/UserLocationRepository.java`, `resources/application.properties`.
- Backend incidents : `backend/services/incident-service/src/main/java/com/resqnow/incident/kafka/MissionGpsConsumer.java`, `realtime/RealtimeWebSocketHandler.java`, `realtime/WebSocketConfig.java`, `service/IncidentService.java`, `service/IncidentAccessChecker.java`, `controller/IncidentController.java`.
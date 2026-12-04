
# OBJECTIF : Intégrer le calcul d'itinéraire routier avec Mapbox Directions API dans ResQNow

Je souhaite intégrer le calcul et l'affichage d'un itinéraire routier dans le frontend React Native de mon application ResQNow.

IMPORTANT : travaille uniquement sur le frontend. Le backend Spring Boot et le système actuel de tracking GPS ne doivent pas être modifiés.

## 1. Analyser l'existant

Avant de coder :
- Analyse la structure actuelle du frontend.
- Identifie le MapScreen et son implémentation Mapbox.
- Identifie le fonctionnement actuel de ResponderMission.
- Identifie comment la position GPS du secouriste est récupérée.
- Identifie comment les coordonnées de l'incident sont obtenues.
- Identifie comment le parcours GPS réel est affiché.
- Réutilise les composants, hooks, services et conventions existants.
- Évite de dupliquer les fonctionnalités déjà implémentées.

## 2. Configurer le token Mapbox

Utiliser une variable d'environnement :

EXPO_PUBLIC_MAPBOX_TOKEN=pk...

- Ne jamais utiliser un token secret (sk...) dans le frontend.
- Ne jamais écrire le token directement dans le code.

## 3. Créer un service Directions

Créer un service dédié, par exemple :

Utiliser l'API officielle :

GET https://api.mapbox.com/directions/v5/mapbox/driving/{coordinates}

Paramètres :
- alternatives=false
- geometries=geojson
- overview=full
- steps=true
- language=fr
- access_token={MAPBOX_TOKEN}

Les coordonnées doivent être envoyées dans cet ordre :
longitude,latitude;longitude,latitude

Le service doit :
- Accepter les coordonnées GPS de départ et d'arrivée.
- Appeler Mapbox Directions API.
- Vérifier les erreurs HTTP et les erreurs retournées par Mapbox.
- Récupérer la géométrie GeoJSON de l'itinéraire.
- Récupérer la distance en mètres.
- Récupérer la durée estimée en secondes.
- Récupérer les instructions de navigation (steps).
- Retourner un objet TypeScript correctement typé.
- Gérer les erreurs et les cas où aucun itinéraire n'est disponible.

Ne pas utiliser de `any` si un typage approprié peut être défini.

## 4. Intégrer le calcul dans ResponderMission

Lorsqu'un secouriste accepte une mission :

1. Récupérer sa position GPS actuelle.
2. Récupérer les coordonnées GPS de l'incident.
3. Appeler le service Directions.
4. Récupérer le résultat de l'itinéraire.
5. Stocker la géométrie dans un état frontend `plannedRoute`.
6. Afficher l'itinéraire sur la carte.

Prévoir :
- Un état de chargement pendant le calcul.
- Une gestion des erreurs.
- Un affichage de la distance.
- Un affichage de la durée estimée.
- Une possibilité de recalculer l'itinéraire.

Ne pas lancer plusieurs requêtes simultanément inutilement.

## 5. Afficher l'itinéraire sur Mapbox

Utiliser les composants existants de `@rnmapbox/maps`, notamment ShapeSource et LineLayer.

Créer une couche distincte pour l'itinéraire planifié :

- ID source : planned-route-source
- ID layer : planned-route-layer
- Couleur : bleu (#2563EB)
- Épaisseur : environ 5
- Extrémités arrondies.

Afficher cette couche uniquement lorsqu'un itinéraire existe.

Ne pas remplacer ni modifier les couches Mapbox existantes.

## 6. Séparer itinéraire planifié et parcours GPS réel

Il est impératif de conserver deux tracés indépendants :

A. plannedRoute :
- Calculé par Mapbox Directions API.
- Représente l'itinéraire routier recommandé entre le secouriste et l'incident.
- Affiché en bleu.
- Peut être recalculé si nécessaire.

B. routeRaw :
- Provient du système actuel de tracking GPS.
- Représente le parcours réellement effectué par le secouriste.
- Continue à être alimenté par le système existant.
- Affiché en vert.
- Ne doit jamais être remplacé par plannedRoute.

Ne modifier ni la logique du tracking GPS, ni MissionGpsConsumer, ni les événements WebSocket existants.

## 7. Gérer le recalcul de l'itinéraire

Ne pas appeler Mapbox Directions API à chaque mise à jour GPS.

Prévoir un mécanisme raisonnable :
- Calcul initial après acceptation de la mission.
- Recalcul lorsque le secouriste s'écarte significativement de l'itinéraire prévu.
- Recalcul si la destination change.
- Éviter les requêtes répétitives et les appels simultanés.
- Annuler ou ignorer les anciennes requêtes si une nouvelle mission remplace la précédente.

Le seuil de déviation doit être configurable.

## 8. Interface utilisateur

Sur l'écran de mission du secouriste, afficher :
- La carte Mapbox.
- La position actuelle du secouriste.
- La position de l'incident.
- L'itinéraire routier planifié en bleu.
- Le parcours réellement effectué en vert.
- La distance restante si elle peut être calculée correctement.
- La durée estimée.
- Un état de chargement et un message d'erreur si le calcul échoue.

Préserver le design actuel de l'application et ses conventions UI.

## 9. Contraintes techniques

- Respecter l'architecture actuelle du frontend.
- Utiliser TypeScript.
- Respecter les principes SOLID sans sur-ingénierie.
- Réutiliser les hooks et services existants.
- Ne pas introduire de dépendances inutiles.
- Ne pas modifier les contrats API du backend.
- Ne pas modifier le fonctionnement actuel du tracking GPS.
- Ne pas créer un deuxième écran de carte si un écran existe déjà.
- Vérifier la compatibilité avec la version actuelle de @rnmapbox/maps.




IMPORTANT : commence par analyser le code existant, puis implémente directement la fonctionnalité en respectant son architecture. Ne te contente pas de fournir des exemples ou du pseudo-code.

# Mode grand événement — Crazi Shoot

Événement grand public : plus de saisie de noms, deux boutons sur la borne, et
une partie qui s'enchaîne en quelques secondes.

| Ce que fait le joueur | Ce que fait la borne |
|---|---|
| appuie sur **JOUEURS** (broche 7) | l'écran affiche « CHOISIR NOMBRE DE JOUEURS » |
| appuie encore | le nombre monte 1 → 2 → 3 → 4 → 1, **START** s'allume |
| appuie sur **START** (broche 6) | la partie démarre, les deux boutons deviennent inactifs |
| joue | — |
| la partie se termine | la partie est enregistrée, **JOUEURS** redevient actif, START reste inactif |

Les joueurs s'appellent **PLAYER 1** à **PLAYER 4**. Le temps d'un tour est fixé
par le game manager pour tout l'événement.

---

## 1. Installation

### a) Le code de l'application

Depuis la racine de votre dépôt `crazyshoot` :

```bat
node patch-crazyshoot-evenement.js --dry-run
node patch-crazyshoot-evenement.js
```

Le script :

- ajoute `crazyshootUI/amz-event.js` (stockage local + API `/api/event/*`) ;
- ajoute `crazyshootUI/renderer/js/amz-event-machine.js` (les 3 états) ;
- ajoute l'écran de choix au `index.html` et son style ;
- branche les messages série `pb` / `b0` / `b1` dans le renderer ;
- enregistre chaque partie terminée ;
- ajoute le bouton JOUEURS au sketch Arduino.

Il crée une sauvegarde `*.avant-evenement` de chaque fichier modifié, vérifie la
syntaxe (`node --check`) et refuse de repasser sur un dépôt déjà corrigé.

Deux précautions :

- les fins de ligne sont respectées : un dépôt cloné sous Windows (CRLF) reste
  en CRLF, un dépôt Linux/Mac reste en LF ;
- rien n'est écrit tant que **toutes** les ancres n'ont pas été trouvées : en cas
  de doute, le script s'arrête, indique le fichier et la ligne en cause, et ne
  touche à rien.

Puis, dans `crazyshootUI` :

```bat
npm install
npm start
```

### b) L'Arduino

Téléversez `crazishootv2/crazishootv2.ino` (Arduino IDE), avec un **bouton
supplémentaire entre la broche 7 et GND** :

```
bouton JOUEURS : broche 7 ─── bouton ─── GND
bouton START   : broche 6 ─── bouton ─── GND   (déjà en place)
```

Les deux boutons sont en `INPUT_PULLUP` : pas de résistance à ajouter.
Pour changer de broche, une seule ligne à modifier en tête du sketch :

```cpp
#define btnPlayers 7
```

### c) Le game manager

Administration → la machine → **Mode grand événement** :

- cocher la case ;
- indiquer le **temps d'un tour** en secondes (ex. 30) ;
- enregistrer : la configuration part immédiatement vers l'application.

Le bouton de la carte « Mode grand événement » permet de renvoyer la
configuration à tout moment (après avoir rallumé un PC, par exemple).

---

## 2. Ce qui a changé dans le code

| Fichier | Changement |
|---|---|
| `amz-event.js` | **nouveau** — configuration persistante + enregistrement des parties + routes HTTP |
| `renderer/js/amz-event-machine.js` | **nouveau** — logique des 3 états, testable sans matériel |
| `renderer/index.html` | écran « CHOISIR NOMBRE DE JOUEURS » (masqué en mode normal) |
| `renderer/css/style.css` | styles de cet écran |
| `renderer/js/renderer.js` | démarrage en mode événement, messages `pb`/`st`, enregistrement en fin de partie |
| `main.js` | création du magasin, canaux IPC, mémorisation de la configuration reçue |
| `server.js` | montage des routes `/api/event/*` |
| `crazishootv2/crazishootv2.ino` | bouton `btnPlayers` (broche 7), verrou des boutons, `ledFlash()` |

Le mode normal (noms saisis depuis le portail) **n'est pas modifié** : sans
configuration d'événement, l'application se comporte exactement comme avant.

---

## 3. Où sont enregistrées les parties

Dans le dossier de données de l'application Electron
(`%APPDATA%\crazishootscreen` sur Windows) :

| Fichier | Contenu |
|---|---|
| `amz-event-config.json` | `{ eventMode, turnSeconds, machineId, updatedAt }` |
| `amz-event-games.json` | les 2000 dernières parties : identifiant, dates, nombre de joueurs, temps par tour, scores par tour, gagnant |

Rien n'est envoyé sur Internet : le game manager vient lire ces données sur le
réseau local.

### API exposée (port 3000)

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/api/event/config` | configuration courante |
| POST | `/api/event/config` | recevoir la configuration du portail |
| GET | `/api/event/games?limit=200` | parties enregistrées + totaux |
| GET | `/api/event/summary` | compteurs (total, aujourd'hui, par nombre de joueurs) |
| POST | `/api/event/game` | ajouter une partie (utilisé par le renderer) |
| POST | `/api/event/reset` | vider les parties (maintenance) |

---

## 4. Messages série

| Sens | Message | Signification |
|---|---|---|
| Arduino → application | `pb` | appui sur JOUEURS |
| Arduino → application | `st` | appui sur START |
| Arduino → application | `pt1` / `bns` | panier / bonus (inchangé) |
| Arduino → application | `ng` / `go` | accusés de réception (inchangé) |
| application → Arduino | `g` / `s` / `n` / `o` / `z` | cycle de jeu (inchangé) |
| application → Arduino | `b0` | verrouille les deux boutons (partie en cours) |
| application → Arduino | `b1` | déverrouille |

Si l'application est arrêtée alors qu'une partie est en cours, le sketch reste
verrouillé : il suffit de relancer l'application (elle envoie `b1`), ou de
débrancher/rebrancher l'Arduino.

---

## 5. Réglages utiles

| Réglage | Où | Valeur par défaut |
|---|---|---|
| Compte à rebours avant le premier tour | `renderer/js/renderer.js` → `AMZ_EVENT_COUNTDOWN_MS` | `3000` ms (7 s en mode normal) |
| Nombre maximum de joueurs | `amz-event-machine.js` → `maxPlayers` | 4 |
| Nombre proposé au premier appui | dernier nombre utilisé | 2 |
| Durée d'un tour | game manager (par machine) | 30 s |
| Nombre d'appuis = un joueur | 1 appui par valeur, bouclage après le maximum | — |

Le compte à rebours est plus court qu'en mode normal (3 s au lieu de 7 s) :
sur un événement, la file d'attente n'attend pas.

---

## 6. Vérifications effectuées

Les tests ont été exécutés sans Electron et sans Arduino, sur le vrai code :

- **23 vérifications** du renderer exécuté dans une DOM simulée (jsdom), en
  pilotant les messages série : arrivée en mode événement, écran de choix,
  incrément et bouclage, START ignoré tant que rien n'est choisi, lancement,
  verrouillage pendant la partie, enregistrement, retour à l'état « JOUEURS
  actif », enchaînement d'une deuxième partie, et **mode normal inchangé** ;
- **25 vérifications** du stockage et des routes HTTP (persistance après
  redémarrage, dédoublonnage, totaux, `/api/event/config`, `/api/event/game`,
  `/api/event/games`, `/api/event/summary`, `/api/event/reset`).

---

## 7. En cas de souci

| Symptôme | Cause probable | Solution |
|---|---|---|
| Les boutons ne font rien | sketch d'origine encore en place | téléverser le sketch corrigé |
| L'écran événement ne s'affiche pas | configuration non reçue | administration → « Envoyer » |
| START ne démarre pas | aucun nombre choisi depuis la fin de la partie | appuyer d'abord sur JOUEURS |
| Les deux boutons sont morts | partie en cours (verrou `b0`) | attendre la fin, ou relancer l'application |
| Aucune partie dans le portail | application pas encore interrogée | page Événement → « Récupérer les parties maintenant » |
| Le bouton répond deux fois | rebond du contact | remplacer le bouton ou ajouter un condensateur 100 nF |

---

## 8. Revenir en arrière

```bat
rem les sauvegardes créées par le correctif
copy crazyshootUI\main.js.avant-evenement crazyshootUI\main.js
copy crazyshootUI\server.js.avant-evenement crazyshootUI\server.js
copy crazyshootUI\renderer\index.html.avant-evenement crazyshootUI\renderer\index.html
copy crazyshootUI\renderer\js\renderer.js.avant-evenement crazyshootUI\renderer\js\renderer.js
copy crazyshootUI\renderer\css\style.css.avant-evenement crazyshootUI\renderer\css\style.css
copy crazishootv2\crazishootv2.ino.avant-evenement crazishootv2\crazishootv2.ino
del crazyshootUI\amz-event.js crazyshootUI\renderer\js\amz-event-machine.js
```

Les parties déjà enregistrées restent dans `amz-event-games.json` (elles ne
gênent pas l'application d'origine).

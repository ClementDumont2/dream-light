# Architecture cible : hexagonale (ports & adapters)

Règles de nommage et de code : voir `conventions.md`.

## L'idée en 4 points

* L'app pilote des lyres DMX. Le **cœur** (`main/application`) contient toute la logique : quoi envoyer à quelle lyre, quand, et ce qui est autorisé dans chaque écran.
* Autour du cœur, des **adapters** branchent le monde extérieur :
   * **en entrée**, ce qui appelle le cœur : l'IPC (donc l'UI), et les tests (`test/`, voir `conventions.md`)
   * **en sortie**, ce que le cœur appelle : la base SQLite, le port série DMX
* Pour la sortie, le cœur déclare une **interface (port)** et l'adapter l'implémente. Le cœur ne connaît jamais SQLite ni le port série.
* But : remplacer une sortie (fausse lyre pour tester sans matériel, autre base) sans toucher au cœur.

## Les 4 dossiers de `src/`

* **shared** : ce que le main et le renderer se partagent (types, messages, API, règles DMX). N'importe rien.
* **main** : process Electron. Seul à toucher la lyre, la base et l'OS.
* **preload** : fait le pont entre le renderer et le main (`window.api` → IPC). Aucune logique.
* **renderer** : l'UI Vue. Ne parle au main que par `window.api`.

## Règles d'import

* `renderer → shared ← main` : main et renderer ne s'importent jamais.
   * Verrou : `tsconfig.web` n'inclut que renderer + shared, `tsconfig.node` que main + preload + shared.
* Dans le main, on importe toujours vers le centre : `adapters → application → domain`.
* `application` n'importe jamais un adapter. Il passe par un port.
* Port seulement pour une **sortie** (base, DMX). Pas d'interface pour une entrée : l'IPC appelle directement la classe du use case.
* `main/composition-root.ts` est le seul fichier qui crée les adapters et les donne aux use cases. Chaque objet y est créé une fois : pas de `static instance` ni de `getXxx()` global.

## Les couches du main

### Cœur : `main/application` (+ `main/domain`)

* **ports/** : interfaces que le cœur demande au monde extérieur
   * `LightRepository`, `PositionRepository`, `AnimationRepository`, `SettingRepository` : lire et écrire en base
   * `Dmx` : envoyer des valeurs aux canaux (pas un repository : ne stocke rien)
* **use-cases/** : ce que l'utilisateur veut faire, une classe par intention
   * `ManageLights` : lister, créer, modifier des lyres (refusé si les règles de `shared/lights.ts` disent non)
   * `ControlLights` : couleur, pan, tilt, gradateur, aller à une position. **Seul point d'écriture DMX.**
   * `ManagePositions` : lister, créer, choisir la position par défaut, enregistrer le pan/tilt d'une lyre
   * `ManageAnimations` : lister (stockées + intégrées), créer, modifier, supprimer
   * `ConnectDmx` : lister les ports série, connecter l'interface choisie et la retenir
   * `AnimationPlayer` : jouer, arrêter, lister les animations en cours. Écrit via `ControlLights`.
* **states/** : un state par mode de l'app. Il accepte ou refuse un message, puis appelle un use case.
   * `home` : accueil, joue les animations
   * `test` : pilotage libre d'une lyre (couleur, pan/tilt, manette, animation)
   * `position` : régler une position avec la manette
   * `animation` : éditer et tester des animations
* **domain/** : calculs purs, sans I/O, utilisés seulement par le main
   * `controller.ts` : stick de la manette → vitesse pan/tilt (zone morte, vitesses réglables)

### Entrées : `main/adapters/ipc`

* Reçoit les appels du renderer.
* **Frontière de confiance** : rejette toute entrée invalide (entier 0–255, id manquant…) avant le cœur.
* Commandes (`app-message`) → state machine → use case.
* Lectures (`ipcMain.handle`) → use case directement.

### Sorties : `main/adapters/database` et `main/adapters/dmx`

* **database** : SQLite (`node:sqlite`, synchrone), un fichier par repository.
* **dmx** : port série. Garantit un octet 0–255 et un canal 1–512.

### Démarrage : `main/index.ts`

* Appelle `compose()` (`composition-root.ts`) : crée les adapters, les use cases, les states et branche l'IPC.
* Puis démarre DMX → state machine → fenêtre.
* À la fermeture : quitte le state courant, éteint les canaux, ferme le port série.

## Arborescence

```
src/
├── shared/                         partagé main + renderer, n'importe rien
│   ├── types/                      données qui passent par l'IPC (lights, positions, animations)
│   ├── messages.ts                 messages renderer → main (union de types, pas de classes)
│   ├── api.ts                      interface de window.api + noms des canaux IPC
│   ├── dmx.ts                      description de la lyre (16 canaux) : CHANNEL, FIXTURE_CHANNELS…
│   ├── lights.ts                   règles DMX (plage 1–512, chevauchement), vérifiées des deux côtés
│   └── color.ts                    hexToRgb
│
├── main/
│   ├── index.ts                    démarrage Electron : compose(), DMX, state machine, fenêtre, fermeture
│   ├── composition-root.ts         compose() : crée adapters, use cases, states et branche l'IPC
│   ├── domain/
│   │   └── controller.ts           stick → vitesse pan/tilt
│   ├── application/                le cœur
│   │   ├── ports/                  light.repository, position.repository, animation.repository, setting.repository, dmx
│   │   ├── states/                 state, state-machine, home, test, position, animation
│   │   └── use-cases/
│   │       ├── lights/             manage-lights, control-lights
│   │       ├── positions/          manage-positions
│   │       ├── dmx/                connect-dmx
│   │       └── animations/         manage-animations, animation-player
│   ├── adapters/
│   │   ├── ipc/                    entrée : handlers ipcMain + validation
│   │   ├── database/               sortie : sqlite-light/position/animation/setting.repository, seed/ (json, 1er démarrage)
│   │   └── dmx/                    sortie : port série
│   └── utils/time.ts               wait
│
├── preload/                        implémente shared/api.ts avec ipcRenderer
│
└── renderer/
    ├── router.ts                   une route = un state forcé côté main
    └── src/
        ├── views/                  Home, LightNew, Positions, Test, Animation, Running, Settings
        ├── components/             navbar, cartes de lyres, manette, blocs d'animation
        ├── composables/            polling manette, polling des animations en cours
        └── utils/                  affichage seulement (degrés pan/tilt, message d'erreur IPC)
```

## Schéma

### Markdown 
```
     ENTRÉES                            CŒUR                               SORTIES
  (appellent le cœur)                                                  (appelées par le cœur)

  renderer (Vue)
     │ window.api
  preload
     │ IPC            ╭──────────────────────────────────────────────╮
  adapters/ipc        │                                              │
  (valide)  commandes─┼─▶ states ──▶ use cases ──▶ ports ◀───────────┼── adapters/database ──▶ SQLite
            lectures──┼────────────▶ use cases         ports ◀───────┼── adapters/dmx ──▶ port série ──▶ lyres
                      │                  │                           │
                      │                  ▼                           │
                      │          domain/controller                   │
                      ╰──────────────────────────────────────────────╯
                          ne connaît que shared et ses propres ports

  shared : types, messages, api, règles DMX. Importable par tous, n'importe rien.
  composition-root.ts : crée les adapters et les branche sur les ports.
```
### Miro
![Schema](./schema.jpg "Schéma d'architecture de l'app")

## Flux

### Une commande : « aller à une position »

```
renderer ──window.api──▶ preload ──IPC──▶ adapters/ipc          entrée invalide ? → erreur
                                              ▼
                                        state test               message autorisé dans ce mode ?
                                              ▼
                                        ControlLights.goToPosition
                                         │                    │
                          LightRepository.getById      PositionRepository.findForLight
                                         ▼
                                  write(light, offsets) ──▶ Dmx.update (port)
                                                              ▲ implémenté par
                                                         adapters/dmx    octet 0–255, canal 1–512
```

### Une lecture : « lister les lyres »

```
renderer ──window.api──▶ preload ──IPC (handle)──▶ adapters/ipc ──▶ ManageLights.list ──▶ LightRepository.findAll
```

* Une lecture ne passe pas par la state machine : elle ne change rien, quel que soit le mode.

## Où mettre quoi

| Je veux…                                              | Je le mets dans                         |
| ----------------------------------------------------- | --------------------------------------- |
| un type qui passe par l'IPC                           | `shared/types`                          |
| une règle utile au formulaire **et** au main          | `shared`                                |
| un calcul pur que seul le main utilise                | `main/domain`                           |
| une nouvelle action utilisateur                       | une méthode d'un use case existant      |
| un nouveau mode d'écran                               | un state dans `application/states`      |
| accéder à un nouveau système externe (fichier, réseau) | un port dans `application/ports` + un adapter |
| un nouveau canal IPC                                  | `shared/api.ts` + `preload` + `adapters/ipc` |
| un affichage, un composant                            | `renderer`                              |

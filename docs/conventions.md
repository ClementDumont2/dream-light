# Imports entre couches
- Règle : `renderer → shared ← main`. Main et renderer ne s'importent jamais, shared n'importe rien (ni main, ni renderer, ni electron)
    - Verrou : tsconfig.web n'inclut que renderer + shared, tsconfig.node que main + preload + shared
- Dans main, les imports vont vers le centre : adapters → application → domain
- Une règle utilisée par les deux process (ex : plage DMX, chevauchement) va dans `shared` ; une règle que seul le main utilise va dans `domain` ou dans le use case
- Interface (port) seulement pour un appel application → extérieur (base, DMX) : c'est elle qui inverse la dépendance
    - Pas d'interface pour un appel extérieur → application (ipc, states → use case) : il va déjà vers l'intérieur
- `main/composition-root.ts` est le seul fichier qui crée les adapters et les injecte dans les use cases
    - Chaque objet y est créé une seule fois (pas de `static instance`, pas de `getXxx()` global) : un objet qui a besoin d'un autre le reçoit par son constructeur

# Naming interfaces
- Interface (Application Layer, `main/application/ports`)
    - Format : Entity-Repository
    - Ex : LightRepository
    - Un port qui ne stocke rien n'est pas un Repository : il est nommé d'après ce qu'il fait (ex : `Dmx`)
- DB Implementation (Adapters, `main/adapters/database`)
    - Format : Tech-Entity-Repository
    - Ex : SqliteLightRepository

# Naming interfaces/implementations files
- Fichiers en kebab-case
- Interface :
    - Ex : light.repository.ts
- Implementation :
    - Ex : sqlite-light.repository.ts

# Repository methods
Style CRUD : les données sont de simples types (`shared/types`), pas des entités riches (pas de DDD tant que le domaine reste mince).

- Pas de nom d'entité dans la méthode, l'interface porte le contexte : `lightRepository.findAll()`, pas `getAllLights()`
    - Exception, sous-entité : on nomme le parent (`positionRepository.findAllForLight(lightId)`)
- `find…` : l'élément peut ne pas exister → `T | undefined` (jamais `null`, c'est ce que renvoie node:sqlite)
- `get…` : l'élément doit exister → lève une erreur sinon. À utiliser quand tous les appelants veulent cette erreur
    - N'exposer que ce qui sert : pas de `findById` si tout le monde veut `getById`, et inversement
- `findAll…` : toujours un tableau, `[]` si vide
- `create(input)` / `update(entity)` séparés quand l'id est généré et qu'un update d'un élément absent doit échouer (ex : lights)
- `save…` (upsert) quand l'élément a une clé naturelle et que l'intention est « fixer cette valeur » (ex : `saveConfig(lightId, positionId, config)`, `INSERT … ON CONFLICT`)
    - Le choix création/modification reste dans le repository, pas un check dans le use case
- `update` reçoit l'entité entière : le use case lit, modifie, renvoie (pas de mise à jour partielle tant qu'il n'y a qu'un écrivain)
- `delete(id)`, ajouté seulement quand un use case en a besoin
- Retour : uniquement ce que l'appelant ne connaît pas encore
    - `create` renvoie l'élément (l'id est généré par le repository)
    - `update`, `save…`, `delete` renvoient `void`, sauf si la base ajoute une valeur (date, compteur…)
- Synchrone tant que l'adapter l'est (node:sqlite est synchrone) : pas de `Promise` « au cas où »
- Le repository ne renvoie que ce qui est stocké (ex : pas les animations intégrées, c'est le use case qui les fusionne)

# Use cases
Un fichier par intention, une méthode par cas d'usage (pas une classe par action : l'injection est faite à la main dans `main/composition-root.ts`, et certaines intentions partagent un état ou un helper).

- Emplacement : `main/application/use-cases/<feature>/` (ex : `lights/`, `positions/`, `animations/`)
- Fichier : `<verbe>-<entite>.ts` en kebab-case, le verbe dit l'intention
    - Ex : `manage-lights.ts`, `control-lights.ts`, `animation-player.ts`
- Classe : même nom en PascalCase (`ManageLights`, `ControlLights`, `AnimationPlayer`)
- Méthodes : nommées d'après ce que veut l'utilisateur, pas d'après le stockage
    - Un verbe = un cas d'usage, sans répéter l'entité si la classe la porte déjà (`controlLights.goToPosition(lightId, positionId)`)
    - Simple passage vers le repository : même mot que le repository (`create`, `update`, `delete`)
    - Pas de `find…` : le use case tranche, `get…` (doit exister, lève une erreur) ou `list…` (`[]` si vide)
    - Pas de vocabulaire technique (`upsert…`, `insert…`) ; une action hors CRUD est nommée par l'intention (`play` / `stop`, pas `createPlayingAnimation`)
- Dépendances : chaque classe ne reçoit par son constructeur que les ports (ou autres use cases) dont elle a besoin
- Un état en mémoire (ex : animations en cours) vit dans une seule classe, celle de l'intention qui le gère
- Un use case peut en appeler un autre (injecté par le constructeur) si la dépendance va dans un seul sens
    - Ex : `AnimationPlayer → ControlLights` (une animation = des appels à ControlLights dans le temps, un seul point d'écriture DMX)
    - Jamais de logique recopiée pour éviter l'appel : deux points d'écriture = deux endroits où maintenir les règles de la lyre
    - Si une boucle apparaît (ex : le pilotage manuel doit stopper l'animation de la lyre), extraire la partie commune dans un service partagé (ex : `LightOutput`) dont les deux dépendent
- Sortir une méthode dans son propre fichier `<verbe>-<entite>.use-case.ts` (classe `XxxUseCase`, méthode `execute()`) seulement si :
    - elle a besoin de dépendances que ses voisines n'utilisent pas
    - ou elle grossit assez pour mériter ses propres tests (ex : un futur `import-show.use-case.ts`)
- Pas d'interface de use case tant qu'il n'y a qu'une implémentation

# Erreurs
- Levée là où tous les appelants sont d'accord que l'absence est une erreur
    - Lyre introuvable → `lightRepository.getById` lève l'erreur, une seule fois
    - Config de position absente pour une lyre → normal : `findForLight` renvoie `undefined`, le use case décide
- `Error` avec un message clair : il traverse l'IPC sous forme de texte (`ipcErrorMessage` côté renderer)
- Classe d'erreur dédiée seulement si quelqu'un l'attrape par son type ; elle se définit alors dans `application`, jamais dans un adapter

# Messages IPC
- `shared/messages.ts` : union de types discriminée par `type`, pas de classes (l'IPC copie les données, le prototype est perdu : `instanceof` et méthodes ne survivent pas)
- Côté main : `switch (msg.type)` sans cast, avec un `default` en `never` pour qu'un message oublié casse la compilation
- Un type TS ne vérifie rien au runtime : les entrées sont validées dans `adapters/ipc`
- Commandes (`app-message`) → state machine → use case ; lectures (`ipcMain.handle`) → use case directement

# DMX
- `shared/dmx.ts` décrit la lyre (Hero Wash 715 HEX LED, mode 16 canaux) : offsets `CHANNEL`, `CHANNEL_LABELS`, `FIXTURE_CHANNELS`, `channelValue`
    - Un seul endroit pour le nombre de canaux : `FIXTURE_CHANNELS`, jamais `14` / `16` en dur
- Vérifications à trois niveaux, chacun son rôle :
    1. `adapters/ipc` : rejette ce que le renderer envoie de faux (entier 0–255, sinon erreur)
    2. `ControlLights.write(light, offsets)` : seul point d'écriture ; traduit offset → canal (`dmxStart + offset`) et refuse un offset hors de la plage de la lyre (sinon on écrit chez la voisine)
    3. `adapters/dmx` : garantit un octet (arrondi, borné 0–255) et un canal 1–512 (le `Buffer` reboucle : 256 → 0)
- Les comportements liés à la lyre vivent dans le main, dans le use case qui écrit (ex : monter le gradateur si une couleur est demandée alors qu'il est à 0, cf. fiche §7.4)
- `write` reçoit la `Light` (lue une fois par `getById`), pas l'id : une méthode qui écrit plusieurs fois ne relit pas la lyre
- Corrections matérielles (ex : pan/tilt ≥ 1) seulement si constatées sur la lyre, la fiche dit 0–255

# Ids
- UUID string généré par l'application (`randomUUID` de `node:crypto`), pas par la base
    - Les animations intégrées ont un id fixe (`"blinking"`, `"rainbow"`…) : les ids doivent rester des strings

# Tests
Vitest + fast-check (propriétés) + StrykerJS (mutations). `npm test`, `npm run test:watch`, `npm run test:mutation`. La fin de `npm test` affiche un récapitulatif (`test/summary-reporter.ts`) : taux de réussite, fichiers en échec, échecs regroupés par cause avec la ligne de `src/` fautive.

- Les 4 préceptes, et l'outil qui vérifie chacun :
    - Le test ne ment pas : `npm run test:mutation` (Stryker). Un mutant survivant = durcir l'assertion, ou supprimer le code s'il ne sert à rien
    - Il se lit en 5 s : Arrange / Act / Assert séparés par une ligne vide, nom de test = comportement métier en français
    - Il couvre ce à quoi on n'a pas pensé : une propriété fast-check dès qu'une règle vaut « pour tout » (bornes DMX, symétrie, aller-retour en base)
    - Il protège l'architecture : `test/architecture.test.ts` vérifie le sens des imports, le nommage et ces conventions. Une nouvelle règle d'archi = un nouveau `it` dans ce fichier
        - Ce qui demande l'AST (méthodes de repository, `switch (x.type)` exhaustif, ids, `throw`) est dans `eslint-rules/conventions.mjs` (`npm run lint`, vérifié par `npm run test:lint-rules`)
- Emplacement : `test/`, hors de `src/` (jamais dans le build). `test/` reproduit `src/` : `shared/`, `domain/`, `application/`, `adapters/`
    - Le code de `src/` n'importe jamais `test/` (vérifié par le test d'architecture)
- `test/support.ts` : un seul fichier d'aides, à découper s'il dépasse ~100 lignes
    - `setup()` : le cœur câblé comme dans `composition-root.ts`, sur SQLite `:memory:` et un `FakeDmx`
    - `aLight({ dmxStart: 17 })` : test data builder, une lyre de `FIXTURE_CHANNELS` canaux
    - `sent(dmx, light, "pan")` : assertion métier, ce que le DMX envoie sur un canal de la lyre
- Pas de faux repositories : SQLite `:memory:` est synchrone et prend < 1 ms, les use cases tournent sur les vrais `Sqlite*Repository`
    - Le jour où un deuxième adapter de base apparaît : faux en mémoire + une suite de contrat par port, jouée contre les deux
- Un seul fake, `FakeDmx`, car le port série est du matériel. Il garde les valeurs brutes (sans borner) : les tests du cœur voient ce que le cœur envoie, le bornage est testé sur `DmxUniverse`
- Des fakes plutôt que des mocks (`vi.fn`) : on vérifie l'état final, pas la séquence d'appels. Un `vi.mock` seulement pour une frontière qu'on ne peut pas lancer en test (`electron` dans `ipc.test.ts`)
- `test/adapters/ipc.test.ts` passe par le vrai `compose()` : il teste le câblage de bout en bout, sans Electron
- Le temps se pilote : `vi.useFakeTimers()` + `vi.advanceTimersByTimeAsync` pour les animations, paramètre `now` pour la manette
- Mutation testing : lent (~1 min), donc lancé à la main avant une PR, pas en pre-commit. Seuil `break` (97 %) dans `stryker.config.json` : on ne le baisse jamais (cliquet)
    - Un survivant se tue en vérifiant le motif d'un rejet (message d'erreur), pas seulement qu'il y a eu rejet : sinon une erreur plus profonde fait passer le test
    - Les survivants restants sont équivalents (texte de log, valeur par défaut sans effet, redondance avec le schéma SQLite) : les laisser, ne pas tordre le code pour eux
    - Après un ajout de test, relancer avec `--force` : le mode incrémental peut garder d'anciens résultats

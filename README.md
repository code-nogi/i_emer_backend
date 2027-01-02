# i-emer — Backend

Belső szervezeti/katonai tájékoztató-, toborzás- és szavazásrendszer backendje.
Bejegyzéseket (információ, toborzás, szavazás) kezel célközönséggel, olvasási
visszaigazolással, hozzászólásokkal, fájlcsatolmányokkal és PPT-exporttal.

A frontend külön projekt a szomszédos (`https://github.com/code-nogi/i_emer_frontend`) mappában
(React + Vite).

Az alkalmazás élő demo-ja az alábbi linken található: `https://hunmetdataapi.hu/i_emer`

---

## Tartalom

- [Technológiai stack](#technológiai-stack)
- [Követelmények](#követelmények)
- [Telepítés és indítás](#telepítés-és-indítás)
- [Környezeti változók](#környezeti-változók)
- [Könyvtárszerkezet](#könyvtárszerkezet)
- [Szervezeti adatok (demó / éles)](#szervezeti-adatok-demó--éles)
- [Azonosítás és jogosultság](#azonosítás-és-jogosultság)
- [API-végpontok](#api-végpontok)
- [Adatmodellek](#adatmodellek)
- [Csatolmányok](#csatolmányok)
- [Archiválás](#archiválás)
- [Naplózás](#naplózás)
- [Hibakezelés](#hibakezelés)
- [Tesztelés](#tesztelés)
- [Ismert korlátok és biztonsági megjegyzések](#ismert-korlátok-és-biztonsági-megjegyzések)

---

## Technológiai stack

| Terület          | Eszköz                               |
| ---------------- | ------------------------------------ |
| Futtatókörnyezet | Node.js (ESM, `.mjs`)                |
| Webkeretrendszer | Express 5                            |
| Adatbázis        | MongoDB + Mongoose 9                 |
| Jogosultság      | CASL (`@casl/ability`)               |
| Azonosítás       | `express-ntlm` (opportunista NTLM)   |
| Fájlfeltöltés    | `multer` (disk storage)              |
| Naplózás         | `pino` + `pino-http`                 |
| Ütemezés         | `node-schedule` (heti archiválás)    |
| PPT-export       | `pptxgenjs`                          |
| Validáció        | `validator` + Mongoose sémavalidáció |
| Egyéb            | `cors`, `dotenv`                     |

---

## Követelmények

- **Node.js 20+** (ESM, top-level await, `fs.promises`, beépített `node --test` miatt).
- **MongoDB** elérhetőség:
  - lokális fejlesztéshez egy futó helyi MongoDB (`mongodb://localhost:27017`),
  - vagy demó/éles módban egy MongoDB Atlas kapcsolat (lásd `DEMO_MODE`).

---

## Telepítés és indítás

```bash
cd backend
npm install

# Környezeti változók: másold le a sablont és töltsd ki
cp .env.example .env   # Windows PowerShell: Copy-Item .env.example .env

npm start              # node index.mjs
```

Indításkor a szerver:

1. ellenőrzi a kötelező env-változókat (`ARCHIVE_SALT`, `DEMO_MODE=true` esetén
   ezeken felül a `DATABASE_URL_REMOTE` és a `DEMO_USERNAME` is) — ha hiányzik, kilép;
2. csatlakozik a MongoDB-hez (újrapróbálkozással hálózati hiba esetén);
3. beütemezi a heti archiválást;
4. a `PORT`-on (alapértelmezés **1188**) figyel.

Az API alap-útvonala: **`/api/v1`** (pl. `http://localhost:1188/api/v1/users/me`).

---

## Környezeti változók

A sablon: [`.env.example`](.env.example). A valódi `.env` **titkot tartalmaz**,
ezért `.gitignore`-olt — soha ne kerüljön verziókezelésbe.

| Változó               | Kötelező   | Leírás                                                                                                                                                       |
| --------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ARCHIVE_SALT`        | ✅         | Az archívum titkosítási kulcsának alapja (SHA-256). Hiánya esetén a szerver indításkor kilép.                                                                |
| `DATABASE_URL_LOCAL`  | ✅ (lokál) | Lokális MongoDB kapcsolati string.                                                                                                                           |
| `DATABASE_URL_REMOTE` | ✅ (demó)  | Távoli (Atlas) kapcsolati string — csak `DEMO_MODE=true` esetén.                                                                                             |
| `PORT`                | ❌         | Szerverport (alapértelmezés: `1188`).                                                                                                                        |
| `CORS_ORIGIN`         | ❌         | Engedélyezett frontend-origin (alapértelmezés: `http://localhost:5173`).                                                                                     |
| `BASE_PATH`           | ❌         | Al-útvonal, amely alá az app be van kötve (pl. `/i_emer`), ha a kiszolgáló (cPanel/Passenger) nem vágja le a prefixet. Üresen hagyva a gyökérről szolgál ki. |
| `DEMO_MODE`           | ❌         | `"true"` esetén demó/éles mód: távoli DB + NTLM-bypass + fix demó-user.                                                                                      |
| `DEMO_USERNAME`       | ❌ (demó)  | A demó-user username-je (a távoli DB-ben LÉTEZŐ user). Csak demó módban.                                                                                     |

A `DEMO_MODE` egyetlen kapcsolóval vált környezetet: `DATABASE_URL_LOCAL` →
`DATABASE_URL_REMOTE`, valódi NTLM → stub (fix demó-user), és a szervezeti adatok
forrása (lásd [Szervezeti adatok](#szervezeti-adatok-demó--éles)).

---

## Könyvtárszerkezet

```
backend/
├── index.mjs                 # Belépési pont: middleware-ek, routing, DB-kapcsolat, listen
├── controllers/              # Route-handlerek
│   ├── usercontroller.mjs
│   ├── informationcontroller.mjs
│   ├── recruitcontroller.mjs
│   ├── votecontroller.mjs
│   ├── commentcontroller.mjs
│   ├── constantcontroller.mjs
│   ├── pptcontroller.mjs
│   └── errorcontroller.mjs   # Központi globalErrorHandler
├── routes/                   # Express routerek (/api/v1/*)
├── models/                   # Mongoose sémák (+ sharedfields.mjs közös mezők)
├── utilities/
│   ├── auth.mjs              # authenticate lánc (ntlm + currentUser/ability feloldás)
│   ├── ntlm.mjs              # NTLM middleware (valódi + demó stub)
│   ├── abilities.mjs         # CASL jogosultsági szabályok
│   ├── controllerhelpers.mjs # Megosztott handler-helperek (checkCan*, setAttachments, ...)
│   ├── fieldwhitelists.mjs   # Body-mezők whitelistje (mass-assignment védelem)
│   ├── upload.mjs            # multer példányok + fájltörlő helperek
│   ├── serverlog.mjs         # pino naplózás (napi fájl)
│   ├── serverarchive.mjs     # Heti titkosított DB-archiválás + retention
│   ├── constants.mjs         # DEMO_MODE, DB-URL + beépített demó (civil) szervezeti adatok
│   ├── constantslive.mjs     # Opcionális éles szervezeti adatok (gitignore-olt, hiányozhat)
│   ├── apperror.mjs          # Operációs hibaosztály
│   ├── asynchelpers.mjs      # catchAsync, withRetry
│   ├── errorclassifier.mjs   # Hálózati/fájl-hiba felismerés
│   └── modelhelpers.mjs
├── tests/                    # Unit tesztek (node --test, DB-független)
├── public/uploads/<owner>/   # Feltöltött csatolmányok (generált, gitignore-olt)
├── logs/                     # Napi naplófájlok (generált, gitignore-olt)
├── archive/                  # Titkosított DB-archívumok (generált, gitignore-olt)
└── *_icon.png, i-emer_logo.* # A PPT-exporthoz használt képek
```

---

## Szervezeti adatok (demó / éles)

A szerepkörök, rangok, csoportok és témák (`USER_ROLES`, `USER_RANKS`,
`USER_GROUPS`, `INFORMATIONTOPICS`) két forrásból jöhetnek, a `DEMO_MODE`
függvényében:

- **Beépített demó adatok** ([`constants.mjs`](utilities/constants.mjs)) — egy
  civil cég szervezeti felépítésére és vezetői szintjeire szabva. Ez a verziózott
  alapértelmezés.
- **Opcionális éles adatok** ([`constantslive.mjs`](utilities/constantslive.mjs)) —
  a valós, szervezetspecifikus adatok. A fájl **`.gitignore`-olt**, ezért a
  publikus/demó telepítésekből hiányozhat.

| Helyzet                                 | Használt adat               |
| --------------------------------------- | --------------------------- |
| `DEMO_MODE=true`                        | beépített demó (civil)      |
| nem demó + `constantslive.mjs` jelen    | éles                        |
| nem demó + `constantslive.mjs` hiányzik | fallback a beépített demóra |

A betöltés **opcionális** (dinamikus `import` + `try/catch`): csak a „modul nem
található" hiba vezet a demó fallbackre; minden más hiba (pl. hibás éles fájl)
továbbdobódik. (Emiatt használ a `constants.mjs` top-level `await`-et.)

> **FONTOS:** a `USER_ROLES` **kulcsai** (`COM`, `DCOM`, `PERS`, …) mindkét
> adatkészletben **azonosak** — a CASL szabályok ([`abilities.mjs`](utilities/abilities.mjs))
> ezekre hivatkoznak hardkódoltan (pl. `COMMANDER_ROLES = ["COM","DCOM"]`). Új
> szervezet felvételekor csak a megjelenített neveket/témákat/csoportokat kell
> kitölteni; a kulcsokat **nem szabad átnevezni**, különben a jogosultságok elromlanak.

---

## Azonosítás és jogosultság

### NTLM-azonosítás ([`ntlm.mjs`](utilities/ntlm.mjs))

A rendszer a bejelentkezett Windows-usert NTLM-mel azonosítja. **Fontos:**
nincs megadva `domaincontroller`, ezért _opportunista_ módban fut — a kliens
által küldött usernevet **jelszó-ellenőrzés nélkül elfogadja**. Ez tehát
**azonosítás**, nem hitelesítési határ (lásd [Ismert korlátok](#ismert-korlátok-és-biztonsági-megjegyzések)).

Demó módban (`DEMO_MODE=true`) a valódi NTLM helyett egy stub fut, ami minden
kérést a `DEMO_USERNAME` userrel azonosít (publikus tárhelyen nincs NTLM-handshake).

### Azonosítási láncok ([`auth.mjs`](utilities/auth.mjs))

- **`authenticate`** = `[ntlmAuth, loadCurrentUser]` — feloldja a DB-usert és a
  belőle épített CASL ability-t, majd a kérésre teszi:
  `request.currentUser` és `request.ability`. A legtöbb írási/olvasási végpont ezt használja.
- **sima `ntlmAuth`** — csak NTLM-azonosítás, DB-user-feloldás nélkül
  (listázó végpontok, `/uploads` kiszolgálás).

A `getCurrentUser` kérésenként **memoizál** (egy kérésen belül max. egy DB-lekérdezés).

### Jogosultság — CASL ([`abilities.mjs`](utilities/abilities.mjs))

A `defineAbilityFor(user)` szerepkör alapján állítja össze a szabályokat. Főbb szabályok:

| Művelet                     | Ki                                   | Megjegyzés                               |
| --------------------------- | ------------------------------------ | ---------------------------------------- |
| `create` (téma)             | a téma `authors` listája             | témánként (`INFORMATIONTOPICS`)          |
| `read` `Document`           | szerző / felelős / célközönség tagja |                                          |
| `update` `Document`         | szerző / felelős                     |                                          |
| `reopen` `Document`         | COM, DCOM                            | csak lezárt (`isClosed: true`) bejegyzés |
| `assign` `Responsible`      | COM, DCOM                            | más felelős kijelölése                   |
| `export` `Presentation`     | COM, DCOM, TPO                       | célközönség-prezentáció                  |
| `create`/`update` `User`    | COM, DCOM, PERS                      | más: csak saját alap adatait             |
| `create`/`update` `Comment` | bárki / csak saját komment           |                                          |

A feltételes szabályok kiértékeléséhez a konkrét példányt `subject("Típus", doc)`
formában kell átadni (lásd a `checkCan*` helpereket).

### Mass-assignment védelem ([`fieldwhitelists.mjs`](utilities/fieldwhitelists.mjs))

A kliens body-jából csak a végpontonként engedélyezett mezők jutnak át
(`filterBody`); minden szerver-kontrollált mező (`author`, `audience`,
`appliedFor`, `votes`, `commentAuthor`, `isClosed`, csatolmányok) kiesik, és a
controller/helper állítja elő biztonságos, szerver-oldali értékkel. Ez a
felhasználó-végpontokra is érvényes: a `_id` és a `role`-ból származtatott
`position` nem írható kliensből (a mezőnkénti jogosultságot ezen felül az
`updateUser` CASL-ellenőrzése dönti el).

---

## API-végpontok

Egységes válaszburok: `{ status, results?, data: { document } }`.
Az `authenticate` oszlop jelzi, hogy a végpont feloldja-e a DB-usert.

### Felhasználók — `/api/v1/users`

| Metódus | Útvonal | Handler                                                | Auth         |
| ------- | ------- | ------------------------------------------------------ | ------------ |
| GET     | `/`     | összes user                                            | ntlmAuth     |
| GET     | `/me`   | bejelentkezett user + CASL szabályok                   | authenticate |
| POST    | `/`     | user létrehozása                                       | authenticate |
| PATCH   | `/:id`  | user módosítása (mező- és rekordszintű jogosultsággal) | authenticate |

> A `/me` **a `/:username` elé** van regisztrálva (különben `username="me"`-ként illeszkedne).

### Információk — `/api/v1/informations`

| Metódus | Útvonal       | Leírás                                    |
| ------- | ------------- | ----------------------------------------- |
| GET     | `/`           | nyitott, a userhez kapcsolódó bejegyzések |
| GET     | `/closed`     | lezárt bejegyzések                        |
| GET     | `/:id`        | egy bejegyzés                             |
| POST    | `/`           | létrehozás (csatolmányokkal)              |
| PATCH   | `/read/:id`   | olvasottá jelölés                         |
| PATCH   | `/close/:id`  | bejegyzés lezárása (szerző/felelős)       |
| PATCH   | `/reopen/:id` | lezárt bejegyzés újranyitása (COM/DCOM)   |
| PATCH   | `/:id`        | módosítás (csatolmányokkal)               |

Minden végpont `authenticate` mögött. A csatolmány-mező neve: `attachments`.

> **Lezárás/újranyitás** csak a dedikált `/close/:id` és `/reopen/:id` végpontokon
> történik — az `isClosed` NINCS az update-whitelistben, a sima `PATCH /:id` nem
> állíthatja. Lezárt bejegyzés a `PATCH /:id`-vel nem is szerkeszthető (400). A
> **zárás** jogosultsága a szerzőé/felelősé (`update`), az **újranyitás** csak
> COM/DCOM (`reopen`). Ugyanez a két végpont a toborzásoknál és szavazásoknál is.

### Toborzások — `/api/v1/recruitments`

Mint az információ, plusz:

| Metódus | Útvonal      | Leírás                                                   |
| ------- | ------------ | -------------------------------------------------------- |
| PATCH   | `/apply/:id` | jelentkezés a toborzásra (versenyhelyzet-mentes `$push`) |

Csatolmány-mező: `attachments`.

### Szavazások — `/api/v1/votes`

Mint az információ, plusz:

| Metódus | Útvonal     | Leírás                                                     |
| ------- | ----------- | ---------------------------------------------------------- |
| PATCH   | `/vote/:id` | szavazat leadása (határidő-/opció-ellenőrzéssel, egyszeri) |

A válasz a láthatósági szabályok szerint elrejti mások szavazatát (`publicity`/`isSecret`).
Csatolmány-mező: `attachments`.

### Hozzászólások — `/api/v1/comments`

| Metódus | Útvonal             | Handler                          | Auth         |
| ------- | ------------------- | -------------------------------- | ------------ |
| GET     | `/`                 | összes komment                   | ntlmAuth     |
| GET     | `/:id`              | egy komment                      | ntlmAuth     |
| GET     | `/anchor/:anchorid` | komment-fa egy bejegyzéshez      | ntlmAuth     |
| GET     | `/count/:anchorid`  | kommentek száma egy bejegyzéshez | ntlmAuth     |
| POST    | `/`                 | létrehozás                       | authenticate |
| PATCH   | `/:id`              | módosítás                        | authenticate |

Létrehozáskor ellenőrzött: az anchor (bejegyzés) létezik, nincs lezárva, a user
olvashatja, és a `commentParent` ugyanahhoz az anchorhoz tartozik.
Csatolmány-mező: `commentAttachments`.

### Konstansok — `/api/v1/constants`

| Metódus | Útvonal      | Leírás                                              |
| ------- | ------------ | --------------------------------------------------- |
| GET     | `/:constant` | `topics` / `userranks` / `userroles` / `usergroups` |

A visszaadott értékek forrása a [szervezeti adatok](#szervezeti-adatok-demó--éles)
(demó vagy éles, a `DEMO_MODE` szerint).

### PPT-export — `/api/v1/pptexport`

| Metódus | Útvonal | Leírás                                                          |
| ------- | ------- | --------------------------------------------------------------- |
| POST    | `/`     | célközönség-prezentáció generálása (**bináris `.pptx`** válasz) |

### Egyéb (nem `/api/v1`)

- **Statikus / SPA** → a `public/` tartalma (frontend build) `express.static`-kal.
  Minden olyan **GET** kérés, ami nem `/api/`, nem `/uploads/` és nem létező
  statikus fájl, a `public/index.html`-t kapja (SPA-fallback) — így a React
  kliensoldali routingja kezeli a mély linkeket és a frissítést. Az ismeretlen
  `/api/*` útvonalak továbbra is JSON-404-et adnak.
- `GET /uploads/*` → feltöltött fájlok kiszolgálása **`ntlmAuth` mögött**,
  `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff` fejlécekkel.

#### Al-útvonalas (sub-path) deploy

Ha a kiszolgáló (pl. cPanel/Passenger) egy al-útvonal alá köti be az appot
(pl. `domain.hu/i_emer`) és **nem** vágja le a prefixet, állítsd be a
`BASE_PATH=/i_emer` env-változót. Ekkor egy korai middleware leveszi a prefixet
a `req.url`-ről, így az összes downstream route a megszokott (prefix nélküli)
útvonalat látja. A **frontendet is ehhez kell igazítani**:

- Vite `base` = `/i_emer/` (build-nél; a dev szerver a gyökéren marad),
- React Router `basename` = a `BASE_URL`-ből,
- az API/csatolmány-origin (`API_ORIGIN`) a prod-buildben az azonos origin +
  base path, ezért a `/i_emer/api/v1/...` és `/i_emer/uploads/...` kérések
  helyesen érkeznek vissza ide.

Ha lehet, egyszerűbb a **gyökérről** kiszolgálni (`BASE_PATH` üres) — akkor
semmilyen frontend-átállítás nem kell.

---

## Adatmodellek

- **User** ([`usermodel.mjs`](models/usermodel.mjs)): `username` (egyedi, `/^[a-z]{2}[a-z0-9]{6}$/`),
  `role`, `rank`, `position` (automatikus a role-ból), `firstname`/`middlename`/`lastname`
  (magyar név-validáció), `iconKey`, `iconColor` (hexszín).
- **Information / Recruit / Vote**: közös mezők a [`sharedfields.mjs`](models/sharedfields.mjs)-ből
  (`type`, `title`, `description`, `audience[]`, `isClosed`, csatolmányok, …).
  A Recruit `appliedFor[]`-t és `deadline`-t, a Vote `optionsAndVotes[]`-t,
  `isSecret`/`publicity`-t és `deadline`-t tesz hozzá.
- **Comment** ([`commentmodel.mjs`](models/commentmodel.mjs)): `commentAnchor`,
  `commentAnchorType`, `commentParent`, `commentAuthor`, `commentText`, `isCancelled`, csatolmányok.

> A kapcsolati id-mezők (`author`, `responsible`, `audience[].id`, …) **String**-ként
> tárolódnak; a `*Details` virtualok (`justOne`) töltik be a kapcsolt usert — ezek
> `null`-t adnak, ha a hivatkozott user már nem létezik.

---

## Csatolmányok

[`upload.mjs`](utilities/upload.mjs): ownerenkénti (`informations`, `recruits`,
`votes`, `comments`) `multer` disk-storage a `public/uploads/<owner>/` alá.

- Egyedi, ütközés- és path-traversal-mentes fájlnév; MIME-típus whitelist; 20 MB/fájl, max. 10 fájl.
- A csatolmányok **soha nem a klienstől** érkeznek adatként — a szerver a feltöltött
  fájlokból állítja elő a `/uploads/...` URL-eket (`toPublicUrl`).
- Törlés: a régi fájlokat csak a **sikeres DB-írás után** töröljük (`deleteUploadedFiles`);
  a hibára futó kérések után maradt „elárvult" feltöltéseket a `globalErrorHandler`
  takarítja (`deleteMulterFiles`).

---

## Archiválás

[`serverarchive.mjs`](utilities/serverarchive.mjs): minden vasárnap éjfélkor a teljes
adatbázist **EJSON**-ná szerializálja (megőrzi az ObjectId/Date típusokat), **AES-256-GCM**
titkosítással az `archive/<dátum>.enc` fájlba írja (aszinkron), majd a **90 napnál
régebbi** archívumokat törli (retention). A titkosítás kulcsa az `ARCHIVE_SALT`-ból képződik.

Visszaállításhoz a `decryptArchive` + `EJSON.parse` használandó.

---

## Naplózás

[`serverlog.mjs`](utilities/serverlog.mjs): `pino` alapú naplózás **napi fájlba**
(`logs/server_<dátum>.log`), valamint `pino-http` a HTTP kérés/válasz naplózásához.

---

## Hibakezelés

Központi [`errorcontroller.mjs`](controllers/errorcontroller.mjs) (`globalErrorHandler`):

- Mongoose `CastError`, `ValidationError`, duplikáció (11000), `MulterError`,
  hibás JSON-törzs (`entity.parse.failed`) → **400**.
- Operációs `AppError`-ök a saját státuszukkal és üzenetükkel térnek vissza.
- Nem-operációs hibák → **500** (üzenet elrejtve).
- A kérés `req.files` fájljai hiba esetén törlődnek (elárvult feltöltés takarítás).

A handlereket a `catchAsync` ([`asynchelpers.mjs`](utilities/asynchelpers.mjs)) csomagolja,
így a dobott hibák automatikusan a `globalErrorHandler`-hez jutnak.

---

## Tesztelés

```bash
npm test     # node --test (beépített Node test-runner)
```

A tesztek a [`tests/`](tests/) mappában vannak (`*.test.mjs`), és a beépített
`node --test` futtatja őket. **DB-függetlenek** (nem igényelnek futó MongoDB-t):
a tiszta üzleti logikát és a biztonság-kritikus részeket fedik, így bárhol
determinisztikusan lefutnak.

| Fájl                                                             | Mit fed                                                                                                                                                                             |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`abilities.test.mjs`](tests/abilities.test.mjs)                 | CASL szabályok: ki mit olvashat/szerkeszthet/nyithat újra, export/assign/User/Comment jogok                                                                                         |
| [`controllerhelpers.test.mjs`](tests/controllerhelpers.test.mjs) | `filterBody`, `checkIsClosed/Reopenable/Deadline/VoteSelection`, `setAttachments`, `setOptionsToVote` (kliens-szavazat eldobás + 400 hibás bemenetre), `checkCanUpdate/Reopen/Read` |
| [`fieldwhitelists.test.mjs`](tests/fieldwhitelists.test.mjs)     | regresszió: `isClosed` nincs az update-whitelistben; a user-whitelistek kizárják az `_id`/`position`-t                                                                              |
| [`upload.test.mjs`](tests/upload.test.mjs)                       | `toPublicUrl`, és a **path-traversal** védelem (kívülre mutató URL nem töröl)                                                                                                       |
| [`constants.test.mjs`](tests/constants.test.mjs)                 | DEMO-adatok: kötelező role-kulcsok, `ALL` csoport, érvényes téma-author/csoport-member hivatkozások                                                                                 |
| [`apperror.test.mjs`](tests/apperror.test.mjs)                   | `AppError` státusz/operational/cause                                                                                                                                                |
| [`errorclassifier.test.mjs`](tests/errorclassifier.test.mjs)     | hálózati / fájl-hiba felismerés                                                                                                                                                     |

> A végpont-szintű (DB-t igénylő) integrációs tesztek jelenleg nincsenek a
> csomagban (nincs `mongodb-memory-server` függőség). Ha kellenek, külön
> hozzáadhatók — a meglévő manuális ellenőrzések mintájára.

---

## Ismert korlátok és biztonsági megjegyzések

> ⚠️ **Éles üzem előtt rendezendő pontok.**

1. **Az NTLM nem hitelesítési határ.** `domaincontroller` nélkül bárki tetszőleges
   usernevet küldhet jelszó-ellenőrzés nélkül, és annak a jogaival dolgozhat.
   Minden írási jogosultság erre épül — élesítés előtt valódi DC-ellenőrzés kell.
2. **Beégetett teszt-user.** Nem-demó módban a `getCurrentUser`
   ([`usercontroller.mjs`](controllers/usercontroller.mjs)) jelenleg **fix teszt-usernevet**
   (`"nj1391jf"`) keres a valódi `request.ntlm.UserName` helyett — ezt élesítés előtt
   vissza kell cserélni.
3. **`.env` titok.** A `.env` adatbázis-jelszót tartalmaz; `.gitignore`-olt, de ha
   valaha verziókezelésbe került, a jelszót cserélni kell.

---

_A kódbázis és a kommentek nyelve magyar; a válaszburok és a mezőnevek angolul kódoltak._

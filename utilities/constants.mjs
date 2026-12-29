/*-------------------------------*/
/*CONSTANTS*/
/*-------------------------------*/
//DEMO_MODE: egyetlen env-flag, ami a demó/éles környezetet kapcsolja (publikus
//tárhely + online MongoDB). Erre épül a DB-választás (lent), az NTLM-bypass
//(ntlm.mjs), a fix demó-user feloldása (usercontroller.mjs) és a szervezeti
//adatok (lent: beépített civil demó vs. opcionális éles). Csak akkor igaz, ha az
//env pontosan a "true" stringet tartalmazza.
const DEMO_MODE = process.env.DEMO_MODE === "true";

const DEV_MODE = process.env.DEV_MODE === "true";

//DEMO módban a távoli (Atlas) adatbázist használjuk, egyébként a lokálisat -
//így ugyanaz a kód fut mindkét környezetben, a különbséget csak a DEMO_MODE adja.
const DATABASE_URL = DEMO_MODE
  ? process.env.DATABASE_URL_REMOTE
  : process.env.DATABASE_URL_LOCAL;

const INFORMATIONTYPES = ["information", "recruitment", "vote"];

/*-------------------------------*/
/*DEMÓ SZERVEZETI ADATOK (civil cég)*/
/*-------------------------------*/
//Alapértelmezett, verziózott szervezeti adatok: egy civil cég felépítésére és
//vezetői szintjeire szabva. Ez az adat kerül használatra DEMO_MODE-ban, illetve
//akkor is, ha az éles adatfájl (constantslive.mjs) nincs jelen.
//
//FONTOS: a USER_ROLES KULCSAI (COM, DCOM, PERS, ...) azonosak az éles adatokéival -
//a jogosultságok (abilities.mjs) ezekre a kulcsokra hivatkoznak hardkódoltan
//(pl. COMMANDER_ROLES = ["COM","DCOM"]), ezért a kulcsokat NEM szabad átnevezni,
//csak a megjelenített NEVEKET civilesítjük. A civil jelentést úgy választottuk,
//hogy illeszkedjen a jogosultsági szerkezethez: COM/DCOM = felsővezetés;
//PERS = HR (a felhasználó-szerkesztő jog); TPO = pénzügy (a prezentáció-export jog).
const DEMO_INFORMATIONTOPICS = {
  general: { name: "általános", authors: ["COM", "DCOM"] },
  finance: { name: "pénzügy", authors: ["COM", "DCOM", "TPO"] },
  hr: { name: "humán erőforrás", authors: ["COM", "DCOM", "PERS"] },
  training: {
    name: "képzés és fejlesztés",
    authors: ["COM", "DCOM", "TRAIN"],
  },
  procurement: { name: "beszerzés", authors: ["COM", "DCOM", "LOG"] },
  facility: {
    name: "létesítménygazdálkodás",
    authors: ["COM", "DCOM", "LOG", "PERS"],
  },
  marketing: { name: "marketing", authors: ["COM", "DCOM", "IDO"] },
  sales: { name: "értékesítés", authors: ["COM", "DCOM", "IC"] },
  it: { name: "informatika", authors: ["COM", "DCOM", "SA"] },
  communication: {
    name: "vállalati kommunikáció",
    authors: ["COM", "DCOM", "TPO", "IDO"],
  },
};
const DEMO_USER_RANKS = {
  clvl: "C-szintű vezető",
  dir: "igazgató",
  srmgr: "senior menedzser",
  mgr: "menedzser",
  lead: "csoportvezető",
  srspec: "senior szakértő",
  spec: "szakértő",
  srassoc: "senior munkatárs",
  assoc: "munkatárs",
  jr: "junior munkatárs",
};
const DEMO_USER_ROLES = {
  COM: "vezérigazgató",
  DCOM: "operatív igazgató",
  TRAIN: "képzési vezető",
  PERS: "HR-vezető",
  LOG: "beszerzési vezető",
  REG: "irodai adminisztrátor",
  TPO: "pénzügyi vezető",
  IDO: "marketingvezető",
  SA: "rendszergazda",
  IC: "értékesítési vezető",
};
const DEMO_USER_GROUPS = {
  ALL: { name: "mindenki" },
  MGMT: { name: "vezetőség", members: ["COM", "DCOM"] },
  HEADS: {
    name: "osztályvezetők",
    members: ["TPO", "PERS", "LOG", "TRAIN", "IDO", "IC", "SA"],
  },
  BACKOFFICE: {
    name: "háttériroda",
    members: ["TPO", "PERS", "LOG", "REG"],
  },
  SALESMKT: { name: "értékesítés és marketing", members: ["IC", "IDO"] },
  IT: { name: "informatika", members: ["SA"] },
};

/*-------------------------------*/
/*SZERVEZETI ADATOK KIVÁLASZTÁSA */
/*-------------------------------*/
//Az éles (katonai) adatok betöltése OPCIONÁLIS: a constantslive.mjs ki van zárva
//a verziókezelésből (.gitignore), ezért a demó/publikus telepítésekből hiányozhat.
//- Ha nem DEMO_MODE-ban futunk ÉS a constantslive.mjs jelen van -> az éles adat.
//- Egyébként (DEMO_MODE, vagy hiányzó éles fájl) -> a fenti beépített demó adat.
//A dinamikus import + try/catch teszi a betöltést opcionálissá; csak a "modul nem
//található" hibát nyeljük el, minden más hibát (pl. hibás éles fájl) továbbdobunk.
let live = null;
if (!DEMO_MODE) {
  try {
    live = await import("./constantslive.mjs");
  } catch (error) {
    if (error.code !== "ERR_MODULE_NOT_FOUND") {
      throw error;
    }
    live = null;
  }
}

const INFORMATIONTOPICS =
  live?.LIVE_INFORMATIONTOPICS ?? DEMO_INFORMATIONTOPICS;
const USER_RANKS = live?.LIVE_USER_RANKS ?? DEMO_USER_RANKS;
const USER_ROLES = live?.LIVE_USER_ROLES ?? DEMO_USER_ROLES;
const USER_GROUPS = live?.LIVE_USER_GROUPS ?? DEMO_USER_GROUPS;

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export {
  DEMO_MODE,
  DEV_MODE,
  DATABASE_URL,
  INFORMATIONTYPES,
  INFORMATIONTOPICS,
  USER_RANKS,
  USER_ROLES,
  USER_GROUPS,
};

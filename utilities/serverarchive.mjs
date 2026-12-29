/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import schedule from "node-schedule";
import mongoose from "mongoose";
import fs from "fs";
import { EJSON } from "bson";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import { serverLog } from "./serverlog.mjs";

/*-------------------------------*/
/*CONSTANTS*/
/*-------------------------------*/
//FONTOS: "archive", nem "achive" - az eredeti kérésben elírás volt.
//Az archive mappát a backend gyökeréhez horgonyozzuk (__dirname/..), nem a
//futtatási munkakönyvtárhoz (cwd) - így a szerver bárhonnan indítva ugyanoda
//ír, az uploads-szal (upload.mjs) konzisztensen.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ARCHIVE_DIR = path.join(__dirname, "../archive");
const ENCRYPTION_ALGORITHM = "aes-256-gcm";
//GCM-nél az IV (initialization vector) szabványos, ajánlott hossza 12 bájt.
const IV_LENGTH = 12;
//A GCM authentikációs tag mindig 16 bájt.
const AUTH_TAG_LENGTH = 16;
//Ennél régebbi (napban) archívumokat a retention takarítás törli. Egy heti
//ütemezés mellett 90 nap ~12-13 archívumot tart meg.
const ARCHIVE_RETENTION_DAYS = 90;

/*-------------------------------*/
/*HELPER FÜGGVÉNYEK*/
/*-------------------------------*/
//A mai dátumot adja vissza fájlnévhez illő formában (pl. 2026_10_18) - a
//serverlog.mjs-ben már bevált mintával megegyezően.
const getDateStringToFilename = () =>
  new Date(Date.now()).toISOString().split("T")[0].replaceAll("-", "_");

//Az adatbázis MINDEN kollekciójának MINDEN dokumentumát kigyűjti - nem
//Mongoose modellenként hardcode-olva, hanem a driver szintjén lekért
//kollekció-lista alapján, hogy egy jövőbeli új modell/kollekció
//automatikusan bekerüljön, anélkül hogy ezt a fájlt módosítani kellene.
const dumpDatabase = async () => {
  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();
  const dump = {};
  for (const { name } of collections) {
    dump[name] = await db.collection(name).find({}).toArray();
  }
  return dump;
};

//A környezeti változóban megadott "salt"-ból egy fix, 32 bájtos AES-256
//kulcsot képez (sha256 hash) - így a salt tetszőleges hosszúságú/formátumú
//szöveg lehet, a kulcs mérete mindig megfelelő marad.
//Szándékosan nem esik vissza semmilyen alapértelmezett értékre: ha a
//környezeti változó hiányzik, az archiválás hibával leáll, nem egy
//gyenge/kitalálható kulccsal titkosít.
const getEncryptionKey = () => {
  const salt = process.env.ARCHIVE_SALT;
  if (!salt) {
    throw new Error(
      "Az ARCHIVE_SALT környezeti változó nincs beállítva - archiválás nem végezhető.",
    );
  }
  return crypto.createHash("sha256").update(salt).digest();
};

//AES-256-GCM titkosítás - minden archiváláshoz új, véletlen IV-t
//generálunk (ez elengedhetetlen a GCM biztonságához, ugyanazt az IV-t
//kulcsonként sosem szabad kétszer felhasználni). A kimenő fájl felépítése:
//[12 bájt IV][16 bájt auth tag][a tényleges titkosított adat].
const encryptArchive = (plainText) => {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]);
};

//A titkosítás inverze - visszaadja az eredeti Extended JSON (EJSON) szöveget.
//Nem kötelező a napi működéshez, de archívum enélkül használhatatlan lenne
//(pl. katasztrófa utáni visszaállításhoz). A visszaállításhoz EJSON.parse()
//kell (nem JSON.parse), hogy az ObjectId/Date típusok helyreálljanak.
const decryptArchive = (encryptedBuffer) => {
  const key = getEncryptionKey();
  const iv = encryptedBuffer.subarray(0, IV_LENGTH);
  const authTag = encryptedBuffer.subarray(
    IV_LENGTH,
    IV_LENGTH + AUTH_TAG_LENGTH,
  );
  const ciphertext = encryptedBuffer.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
  const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
};

//Az ARCHIVE_RETENTION_DAYS-nél régebbi .enc archívumokat törli, hogy a mappa
//ne hízzon korlátlanul. Best-effort: ha nincs még archive mappa, nincs teendő;
//egy fájl törlési hibája nem állítja meg a többi takarítását.
const cleanupOldArchives = async () => {
  const maxAgeMs = ARCHIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const now = Date.now();
  let entries;
  try {
    entries = await fs.promises.readdir(ARCHIVE_DIR);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  for (const entry of entries) {
    if (!entry.endsWith(".enc")) continue;
    const fullPath = path.join(ARCHIVE_DIR, entry);
    try {
      const stats = await fs.promises.stat(fullPath);
      if (now - stats.mtimeMs > maxAgeMs) {
        await fs.promises.unlink(fullPath);
        serverLog("info", `🗑️ Régi archívum törölve (retention): ${fullPath}`);
      }
    } catch (error) {
      serverLog(
        "warn",
        `⚠️ Archívum takarítás sikertelen (${fullPath}): ${error.message}`,
      );
    }
  }
};

/*-------------------------------*/
/*ARCHIVÁLÁS*/
/*-------------------------------*/
//Egyetlen archiválási kört futtat le: lementi, titkosítja és fájlba írja
//az adatbázis teljes tartalmát, majd takarítja a régi archívumokat. Hibát nem
//dob tovább (serverLog-gal naplózza) - egy sikertelen archiválás ne állítsa
//meg/crashelje a szervert, ha ezt egy ütemezett job hívja.
//- A dump EJSON-nel (Extended JSON) szerializálódik, nem sima JSON.stringify-jal,
//  így az ObjectId/Date típusok megmaradnak, és az archívum visszaállítható.
//- A fájlírás aszinkron (fs.promises), hogy ne blokkolja az event loopot.
const archiveDatabase = async () => {
  try {
    await fs.promises.mkdir(ARCHIVE_DIR, { recursive: true });
    const dump = await dumpDatabase();
    const plainText = EJSON.stringify(dump);
    const encrypted = encryptArchive(plainText);
    const filePath = path.join(ARCHIVE_DIR, `${getDateStringToFilename()}.enc`);
    await fs.promises.writeFile(filePath, encrypted);
    serverLog("info", `✅ Adatbázis archiválás sikeres: ${filePath}`);
    await cleanupOldArchives();
    return filePath;
  } catch (error) {
    serverLog("error", `❌ Adatbázis archiválás sikertelen: ${error.message}`);
  }
};

//Minden vasárnap éjfélkor (00:00) lefuttatja az archiválást - cron
//formátum: "perc óra nap hónap hét_napja", a hét napja 0 = vasárnap.
const scheduleWeeklyArchive = () => {
  schedule.scheduleJob("0 0 * * 0", archiveDatabase);
  serverLog(
    "info",
    "✅ Heti adatbázis-archiválás beütemezve (minden vasárnap éjfélkor).",
  );
};

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export { archiveDatabase, decryptArchive, scheduleWeeklyArchive };

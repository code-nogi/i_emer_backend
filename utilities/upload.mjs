/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import AppError from "./apperror.mjs";
import { serverLog } from "./serverlog.mjs";

/*-------------------------------*/
/*GLOBAL VARIABLES               */
/*-------------------------------*/
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

//A "public" alatt tárolt fájlok az express.static miatt közvetlenül
//elérhetők lesznek a "/uploads/<owner>/<fájlnév>" URL-en.
const PUBLIC_DIR = path.join(__dirname, "../public");
const UPLOADS_DIR = path.join(PUBLIC_DIR, "uploads");

const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
];

/*-------------------------------*/
/*MULTER PÉLDÁNY LÉTREHOZÁSA     */
/*-------------------------------*/
//Egy adott "tulajdonoshoz" (information, comment, event, vote, stb.) tartozó,
//saját mappába mentő multer-példányt ad vissza - így a különböző eredetű
//csatolmányok nem keverednek egy közös mappában.
const createUpload = (owner) => {
  const uploadDir = path.join(UPLOADS_DIR, owner);
  fs.mkdirSync(uploadDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (request, file, callback) => {
      callback(null, uploadDir);
    },
    filename: (request, file, callback) => {
      //Egyedi fájlnév, hogy elkerüljük az ütközést és a path traversalt -
      //az eredeti fájlnevet nem használjuk fel közvetlenül.
      const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `${uniqueSuffix}${extension}`);
    },
  });

  const fileFilter = (request, file, callback) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return callback(null, true);
    }
    callback(new AppError(`Nem támogatott fájltípus: ${file.mimetype}`, 400));
  };

  return multer({
    storage,
    fileFilter,
    limits: {
      fileSize: 20 * 1024 * 1024, //20 MB / fájl
      files: 10,
    },
  });
};

//A feltöltött fájl elérési útjából (multer: file.path) a public/ mappához
//képesti, "/"-lel kezdődő URL-t képez (pl. "/uploads/comments/xyz.pdf") -
//ezt kell elmenteni a modellek attachments-szerű mezőibe, és ez szolgálja
//ki majd az express.static-on keresztül.
const toPublicUrl = (file) => {
  const relativePath = path
    .relative(PUBLIC_DIR, file.path)
    .split(path.sep)
    .join("/");
  return `/${relativePath}`;
};

//A toPublicUrl inverze: egy korábban elmentett "/uploads/<owner>/<fájlnév>"
//alakú URL-ből visszaállítja a fájl tényleges, lemezen lévő elérési útját.
//VÉDELEM (path traversal): path.resolve feloldja a ".." szegmenseket, és ha
//az eredmény kilép az UPLOADS_DIR alól, null-t adunk vissza - így egy
//"/../../index.mjs"-szerű, DB-be csempészett érték sem törölhet a feltöltési
//mappán kívüli fájlt.
const toDiskPath = (publicUrl) => {
  const resolved = path.resolve(
    PUBLIC_DIR,
    ...publicUrl.split("/").filter(Boolean),
  );
  if (
    resolved !== UPLOADS_DIR &&
    !resolved.startsWith(UPLOADS_DIR + path.sep)
  ) {
    return null;
  }
  return resolved;
};

//Korábban feltöltött csatolmány-fájlok törlése lemezről (pl. amikor a
//kliens eltávolítja a meglévő csatolmányokat egy módosítás során). A cél
//az adatbázis-mezővel való összhang, nem a fájlrendszer állapotának
//szigorú garantálása - ezért egy-egy fájl hibáját (pl. már nincs ott)
//csak naplózzuk, nem dobjuk tovább, hogy egy hiányzó fájl ne akassza meg
//a többi törlését/a kérést.
const deleteUploadedFiles = async (publicUrls = []) => {
  await Promise.all(
    publicUrls.map(async (publicUrl) => {
      const diskPath = toDiskPath(publicUrl);
      //Az UPLOADS_DIR-en kívülre mutató (gyanús) útvonalat nem töröljük.
      if (!diskPath) {
        serverLog(
          "warn",
          `⚠️ Csatolmány törlése elutasítva (kilép a feltöltési mappából): ${publicUrl}`,
        );
        return;
      }
      try {
        await fs.promises.unlink(diskPath);
      } catch (error) {
        if (error.code !== "ENOENT") {
          serverLog(
            "warn",
            `⚠️ Csatolmány törlése sikertelen (${publicUrl}): ${error.message}`,
          );
        }
      }
    }),
  );
};

//A kérés feldolgozása közben a multer által MÁR lemezre írt fájlok törlése,
//amikor a kérés végül hibára fut (pl. validációs/DB-hiba, jogosultság-hiány a
//handlerben) - így nem maradnak "elárvult", egyetlen dokumentumból sem
//hivatkozott feltöltések. A multer a fájlokat a handler LEFUTÁSA ELŐTT a
//lemezre írja, ezért a takarítást a globalErrorHandler végzi a req.files
//alapján (ezek a multer-fájl objektumok, a tényleges lemezútvonalat a .path
//mező tartalmazza). Best-effort: egy-egy fájl hibáját csak naplózzuk, nem
//dobjuk tovább, hogy a hiba-válasz küldését ne akassza meg.
const deleteMulterFiles = async (files = []) => {
  await Promise.all(
    (files ?? []).map(async (file) => {
      if (!file?.path) {
        return;
      }
      try {
        await fs.promises.unlink(file.path);
      } catch (error) {
        if (error.code !== "ENOENT") {
          serverLog(
            "warn",
            `⚠️ Elárvult feltöltés törlése sikertelen (${file.path}): ${error.message}`,
          );
        }
      }
    }),
  );
};

/*-------------------------------*/
/*OWNERENKÉNTI MULTER PÉLDÁNYOK  */
/*-------------------------------*/
const informationUpload = createUpload("informations");
const commentUpload = createUpload("comments");
const recruitUpload = createUpload("recruits");
const voteUpload = createUpload("votes");

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export {
  informationUpload,
  commentUpload,
  recruitUpload,
  voteUpload,
  toPublicUrl,
  deleteUploadedFiles,
  deleteMulterFiles,
  UPLOADS_DIR,
};

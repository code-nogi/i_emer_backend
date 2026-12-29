/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import AppError from "../utilities/apperror.mjs";
import { serverLog } from "../utilities/serverlog.mjs";
import { deleteMulterFiles } from "../utilities/upload.mjs";

/*-------------------------------*/
/*ISMERT HIBÁK ÁTALAKÍTÁSA       */
/*-------------------------------*/
//Érvénytelen Mongo ObjectId (pl. hibás formátumú :id route paraméter)
const handleCastErrorDB = (error) =>
  new AppError(`Érvénytelen érték: ${error.path}: ${error.value}.`, 400);

//Mongoose séma-validációs hiba (required, enum, custom validator, stb.)
const handleValidationErrorDB = (error) => {
  const messages = Object.values(error.errors).map((el) => el.message);
  return new AppError(`Érvénytelen adatok. ${messages.join(" ")}`, 400);
};

//Egyedi (unique) index ütközés
const handleDuplicateFieldsDB = (error) => {
  const field = Object.keys(error.keyValue ?? {})[0];
  const value = error.keyValue?.[field];
  return new AppError(
    `A(z) "${value}" érték már foglalt a(z) "${field}" mezőnél. Kérlek, adj meg másik értéket.`,
    400,
  );
};

//Multer feltöltési hibák
const MULTER_ERROR_MESSAGES = {
  LIMIT_FILE_SIZE: "A feltöltött fájl mérete meghaladja a megengedett limitet.",
  LIMIT_FILE_COUNT: "Túl sok fájlt próbáltál egyszerre feltölteni.",
  LIMIT_UNEXPECTED_FILE: "Nem várt mezőnévvel érkezett a feltöltött fájl.",
};
const handleMulterError = (error) =>
  new AppError(
    MULTER_ERROR_MESSAGES[error.code] ?? "A fájlfeltöltés sikertelen volt.",
    400,
  );

//Hibás JSON kérés-törzs: az express.json() body-parsere SyntaxError-t dob
//(type: "entity.parse.failed", status: 400). Ez KLIENS-hiba, ezért 400-zal
//és egy biztonságos üzenettel válaszolunk - különben a lenti "nem AppError"
//ág isOperational=false-ra állítaná, és 500 menne vissza.
const handleBodyParseError = () =>
  new AppError("A kérés törzse érvénytelen (hibás JSON formátum).", 400);

/*-------------------------------*/
/*VÁLASZ KÜLDÉSE                 */
/*-------------------------------*/
const sendError = (error, response) => {
  //Operational hiba (AppError-ból származó, előre látott hiba eset):
  //a hibaüzenet biztonságosan visszaadható a kliensnek.
  if (error.isOperational) {
    return response.status(error.statusCode).json({
      status: error.status,
      message: error.message,
    });
  }

  //Programozási/ismeretlen hiba: a részleteket csak a szerverlogba írjuk ki,
  //a kliens felé egy általános üzenetet küldünk.
  serverLog("error", `❌ Váratlan szerverhiba: ${error.stack || error}`);
  response.status(500).json({
    status: "error",
    message: "Váratlan hiba történt a szerveren.",
  });
};

/*-------------------------------*/
/*GLOBÁLIS ERROR HANDLER         */
/*-------------------------------*/
//FONTOS: 4 paraméteres middleware-nek kell maradnia (error, request,
//response, next) - az Express csak így ismeri fel error handlerként,
//és csak next(error) hívásokkal jut el ide a vezérlés.
const globalErrorHandler = (error, request, response, next) => {
  //Elárvult feltöltések takarítása: ha a kérés hibára futott, a multer által
  //már lemezre írt fájlok (request.files) egyetlen dokumentumba sem kerültek
  //be (a handler nem jutott el a sikeres mentésig), ezért töröljük őket.
  //Best-effort, fire-and-forget: nem várjuk meg és nem blokkoljuk vele a
  //hiba-válasz küldését (a deleteMulterFiles maga nem dob hibát).
  if (request.files?.length) {
    deleteMulterFiles(request.files).catch(() => {});
  }

  let handledError = error;

  if (error.name === "CastError") {
    handledError = handleCastErrorDB(error);
  } else if (error.name === "ValidationError") {
    handledError = handleValidationErrorDB(error);
  } else if (error.code === 11000) {
    handledError = handleDuplicateFieldsDB(error);
  } else if (error.name === "MulterError") {
    handledError = handleMulterError(error);
  } else if (error.type === "entity.parse.failed") {
    handledError = handleBodyParseError(error);
  } else if (!(error instanceof AppError)) {
    //Minden más, nem előre látott hibatípus - nem operational,
    //hogy a sendError elrejtse a részleteket a kliens elől.
    handledError = new AppError(error.message, error.statusCode ?? 500);
    handledError.isOperational = false;
    handledError.stack = error.stack;
  }

  sendError(handledError, response);
};

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export default globalErrorHandler;

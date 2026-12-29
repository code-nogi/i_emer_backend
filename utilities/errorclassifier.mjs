/*-------------------------------*/
/* ERROR CLASSIFIER ELEMENTS */
/*-------------------------------*/

// Hálózati hibák (pl. letöltés, kapcsolat bontás, DNS hiba)
const isNetworkError = (err) => {
  return (
    err.code === "ENOTFOUND" ||
    err.code === "ECONNRESET" ||
    err.code === "ECONNREFUSED" ||
    err.code === "ETIMEDOUT" ||
    err.name === "RequestError" ||
    err.name === "MongooseServerSelectionError" ||
    err.name === "MongoServerSelectionError" ||
    err.name === "MongoNetworkError" ||
    err.name === "MongoNetworkTimeoutError"
  );
};

// Fájlkezelési hibák (file read/write, unlink, access)
// Ezek azok, amik retry-olhatók, mert sokszor átmeneti állapotot jeleznek.
const isFileHandlingError = (err) => {
  return (
    err.code === "EBUSY" || // fájl épp használatban
    err.code === "EMFILE" || // túl sok megnyitott fájl
    err.code === "ENOENT" || // fájl nem található
    err.code === "EPERM" || // nincs jogosultság
    err.code === "EACCES" // hozzáférés megtagadva
  );
};

// Alacsony szintű fájlrendszer hibák
// (ritkább, de előfordulhat, pl. eszközhiba, I/O error)
const isFileSystemError = (err) => {
  return (
    err.code === "EIO" || // input/output hiba
    err.code === "EAGAIN" // erőforrás átmenetileg nem elérhető
  );
};

/*-------------------------------*/
/* MODUL EXPORT */
/*-------------------------------*/
export { isNetworkError, isFileHandlingError, isFileSystemError };

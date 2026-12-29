/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import pino from "pino";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

/*-------------------------------*/
/*CONSTANTS*/
/*-------------------------------*/
//FONTOS: a logs mappát a backend gyökeréhez horgonyozzuk (__dirname/..), nem a
//futtatási munkakönyvtárhoz (cwd) - így a szerver bárhonnan indítva ugyanoda
//ír, az uploads-szal (upload.mjs) konzisztensen.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOG_DIR = path.join(__dirname, "../logs");

/*-------------------------------*/
/*NAPI LOG-ROTÁCIÓ*/
/*-------------------------------*/
fs.mkdirSync(LOG_DIR, { recursive: true });

const getDateStringToFilename = () =>
  new Date(Date.now()).toISOString().split("T")[0].replaceAll("-", "_");

const createDailyStream = (dateString) =>
  pino.destination({
    dest: path.join(LOG_DIR, `server_${dateString}.log`),
    sync: true,
  });

let currentDateString = null;
let currentStream = null;

const rotatingDestination = {
  write(chunk) {
    const todayString = getDateStringToFilename();
    if (todayString !== currentDateString) {
      currentStream?.end();
      currentStream = createDailyStream(todayString);
      currentDateString = todayString;
    }
    currentStream.write(chunk);
  },
};

const pinoLogger = pino(
  {
    level: "info",
    timestamp: pino.stdTimeFunctions.isoTime,
  },
  rotatingDestination,
);

const serverLog = (type, message) => {
  pinoLogger[type](message);
  console.log(`${new Date(Date.now()).toISOString()} ${message}`);
};

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export { serverLog, pinoLogger };

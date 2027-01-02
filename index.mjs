/*TODOS:
1. 
2. 
3. 
*/

/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import express from "express";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import "dotenv/config";
import pinoHttp from "pino-http";
import cors from "cors";
import userRouter from "./routes/userroutes.mjs";
import informationRouter from "./routes/informationroutes.mjs";
import recruitRouter from "./routes/recruitroutes.mjs";
import voteRouter from "./routes/voteroutes.mjs";
import commentRouter from "./routes/commentroutes.mjs";
import constantRouter from "./routes/constantroutes.mjs";
import pptRouter from "./routes/pptroutes.mjs";
import { DATABASE_URL } from "./utilities/constants.mjs";
import { withRetry } from "./utilities/asynchelpers.mjs";
import { serverLog, pinoLogger } from "./utilities/serverlog.mjs";
import { scheduleWeeklyArchive } from "./utilities/serverarchive.mjs";
import { isNetworkError } from "./utilities/errorclassifier.mjs";
import AppError from "./utilities/apperror.mjs";
import globalErrorHandler from "./controllers/errorcontroller.mjs";
import ntlmAuth from "./utilities/ntlm.mjs";
import { UPLOADS_DIR } from "./utilities/upload.mjs";

/*-------------------------------*/
/*ENV VALIDATION*/
/*-------------------------------*/
const requiredEnv = ["ARCHIVE_SALT"];
//DEMO módban a távoli DB és a fix demó-user elengedhetetlen - hiányukban
//inkább induláskor álljon le a szerver, mint hogy később 404/undefined
//kapcsolati hibába fusson.
if (process.env.DEMO_MODE === "true") {
  requiredEnv.push("DATABASE_URL_REMOTE", "DEMO_USERNAME");
}
if (!requiredEnv.every((key) => process.env[key])) {
  console.error(
    `${new Date(Date.now()).toISOString()} ❌ Hiányzó környezeti (env) változó!`,
  );
  process.exit(1);
}

/*-------------------------------*/
/*GLOBAL VARIABLES*/
/*-------------------------------*/
const server = express();

const port = process.env.PORT || 1188;
const corsOrigin = process.env.CORS_ORIGIN || "http://localhost:5173";
//Al-útvonal (cPanel/Passenger base path), amely alá az app be van kötve.
//Üres, ha a gyökérről szolgálunk ki. Pl. BASE_PATH=/i_emer
const basePath = process.env.BASE_PATH || "";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/*-------------------------------*/
/*SERVER MIDDLEWARES*/
/*-------------------------------*/
//Base path levágása: a cPanel/Passenger a prefixet (pl. /i_emer) nem vágja le,
//ezért itt tesszük meg, hogy a downstream route-ok a prefix nélküli utat lássák.
//Üres BASE_PATH esetén nem fut semmi extra.
if (basePath) {
  server.use((request, response, next) => {
    if (request.url === basePath) {
      request.url = "/";
    } else if (request.url.startsWith(basePath + "/")) {
      request.url = request.url.slice(basePath.length);
    }
    next();
  });
}

//JSON handler middleware
server.use(express.json());

//CORS permission
server.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  }),
);

//HTTP request/response log
server.use(pinoHttp({ logger: pinoLogger }));

//Attachments route
server.use(
  "/uploads",
  ntlmAuth,
  express.static(UPLOADS_DIR, {
    setHeaders: (response) => {
      response.setHeader("Content-Disposition", "attachment");
      response.setHeader("X-Content-Type-Options", "nosniff");
    },
  }),
);

//Static Routing (frontend / SPA)
server.use(express.static(path.join(__dirname, "./public")));

//API Routing
server.use("/api/v1/users", userRouter);
server.use("/api/v1/informations", informationRouter);
server.use("/api/v1/recruitments", recruitRouter);
server.use("/api/v1/votes", voteRouter);
server.use("/api/v1/comments", commentRouter);
server.use("/api/v1/constants", constantRouter);
server.use("/api/v1/pptexport", pptRouter);

//SPA-fallback
server.get(/.*/, (request, response, next) => {
  if (
    request.path.startsWith("/api/") ||
    request.path.startsWith("/uploads/")
  ) {
    return next();
  }
  response.sendFile(path.join(__dirname, "./public/index.html"));
});

//Routing fails
server.all(/.*/, (request, response, next) => {
  serverLog(
    "warn",
    `⚠️ Az alábbi keresett útvonal nem található: ${request.originalUrl}`,
  );
  next(new AppError(`Can't find ${request.originalUrl} on this server!`, 404));
});

//Global error handler
server.use(globalErrorHandler);

/*-------------------------------*/
/*DATABASE CONNECTION*/
/*-------------------------------*/
const connectToDatabase = async () => {
  const dbname = "i-emer_database";
  await mongoose.connect(DATABASE_URL);
  const connectionMessage = `✅ Csatlakozás sikeres a ${dbname} adatbázishoz.`;
  serverLog("info", connectionMessage);
  return;
};

await withRetry(async () => await connectToDatabase(), {
  subject: "Adatbázis csatlakozás",
  retries: 5,
  shouldRetry: (error) => isNetworkError(error),
});

//Weekly DB-archive
scheduleWeeklyArchive();

/*-------------------------------*/
/*SERVER LISTENING*/
/*-------------------------------*/
server.listen(port, () => {
  const message = `✅ A szerver figyel a ${port} porton.`;
  serverLog("info", message);
});

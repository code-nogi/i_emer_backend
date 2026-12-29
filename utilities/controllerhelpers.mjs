/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import Userdata from "../models/usermodel.mjs";
import { getCurrentUser } from "../controllers/usercontroller.mjs";
import { USER_GROUPS } from "./constants.mjs";
import { toPublicUrl, deleteUploadedFiles } from "./upload.mjs";
import AppError from "./apperror.mjs";
import { subject } from "./abilities.mjs";

/*-------------------------------*/
/*CONTROLLER HELPEREK            */
/*-------------------------------*/
//Az Id szerinti egyedi document lekérdezésnél a nem létező Id kiszűrése.
//FONTOS: DOB (nem next-et hív) - a catchAsync-be csomagolt handlerből a throw
//eljut a globalErrorHandler-ig (404), ÉS egyúttal meg is állítja a handlert,
//így nem fut rá a 200-as válaszküldésre. (A getDocumentById is így, throw-val
//jelzi a hiányt.)
const checkDocumentById = (document) => {
  if (!document) {
    throw new AppError("No document found with that ID!", 404);
  }
};

//A frontend az "audience" mezőben egy USER_GROUPS-kulcsot (pl. "STAFF"),
//"ALL"-t, vagy "custom"-ot küld (utóbbi esetén a konkrét userek ID-jai a
//"customaudience" mezőben érkeznek) - ezt oldjuk fel a séma által elvárt,
//{ id, checkTime } alakú tömbre (checkTime még nincs kitöltve, hiszen a
//címzett még nem jelölte olvasottnak).
const resolveAudience = async (body) => {
  const { audienceGroup, customaudience } = body;

  const toAudienceEntries = (ids) => ids.map((id) => ({ id }));

  if (audienceGroup === "custom") {
    const ids = Array.isArray(customaudience)
      ? customaudience
      : [customaudience].filter(Boolean);
    return toAudienceEntries(ids);
  }

  if (audienceGroup === "ALL") {
    const allUsers = await Userdata.find().select("_id");
    return toAudienceEntries(allUsers.map((user) => user._id.toString()));
  }

  const group = USER_GROUPS[audienceGroup];
  if (!group) {
    return [];
  }
  const members = await Userdata.find({ role: { $in: group.members } }).select(
    "_id",
  );
  return toAudienceEntries(members.map((user) => user._id.toString()));
};

//FONTOS: ha a kliens audienceGroup-ot küld (update esetén is - pl. mert
//az űrlap mindig visszaküldi az aktuális audience-kiválasztást), a
//resolveAudience mindig FRISS, checkTime NÉLKÜLI { id } bejegyzéseket ad
//vissza - enélkül a merge nélkül ez felülírná/elveszítené azoknak a
//checkTime-ját, akik már megjelölték olvasottnak (updateReadX). Ezért
//minden már meglévő (existingAudience-ben szereplő) tagnál megtartjuk a
//korábbi checkTime-ot; csak az ÚJONNAN bekerülő tagoknak nincs checkTime-ja.
const setAudience = async (requestBody, existingAudience = []) => {
  if (requestBody.audienceGroup) {
    const resolved = await resolveAudience(requestBody);
    const existingCheckTimes = new Map(
      (existingAudience ?? []).map((entry) => [entry.id, entry.checkTime]),
    );
    requestBody.audience = resolved.map((entry) => ({
      id: entry.id,
      checkTime: existingCheckTimes.get(entry.id),
    }));
    delete requestBody.customaudience;
  }
};

//FONTOS: a kliens az optionsAndVotes-ot (opció-címkék) JSON-stringként
//küldi, DE a szavazatokat (votes) sosem a klienstől kellene elfogadni -
//azokat kizárólag az updateVotingVote (dedikált $push végpont) írhatja.
//Ezért minden, a CÍMKE (option) alapján már meglévőnek talált opcióhoz a
//korábbi (adatbázisbeli) votes tömböt tartjuk meg, a kliens által esetleg
//mellékelt votes-ot figyelmen kívül hagyva; egy valóban ÚJ opció (új
//címkével) üres votes-szal indul.
const setOptionsToVote = async (requestBody, existingOptionsAndVotes = []) => {
  if (requestBody.optionsAndVotes) {
    //A kliens-bemenet (JSON-string) hibája KLIENS-hiba (400), nem szerverhiba:
    //a nyers JSON.parse SyntaxError-ja AppError nélkül 500-at adna. Ezért a
    //parse-t védjük, és azt is ellenőrizzük, hogy az eredmény tömb-e (egy
    //érvényes, de nem tömb JSON - pl. {} - a lenti .map-nél dobna 500-at).
    let parsed;
    try {
      parsed = JSON.parse(requestBody.optionsAndVotes);
    } catch {
      throw new AppError(
        "Érvénytelen szavazási opciók: a mező nem olvasható (hibás JSON).",
        400,
      );
    }
    if (!Array.isArray(parsed)) {
      throw new AppError(
        "Érvénytelen szavazási opciók: a mező tömböt kell tartalmazzon.",
        400,
      );
    }
    const existingVotesByOption = new Map(
      (existingOptionsAndVotes ?? []).map((entry) => [
        entry.option,
        entry.votes,
      ]),
    );
    requestBody.optionsAndVotes = parsed.map((entry) => ({
      option: entry.option,
      votes: existingVotesByOption.get(entry.option) ?? [],
    }));
  }
};

//FONTOS: ez a helper MAGA nem töröl fájlt a lemezről - csak összeállítja az
//új attachments tömböt (request.body[key]), és VISSZAADJA az eltávolítandó
//(régi) fájlok listáját. A tényleges törlést a hívónak KIZÁRÓLAG a sikeres
//adatbázis-írás UTÁN szabad elvégeznie (deleteUploadedFiles). Így ha a mentés
//elhasal, a catchAsync rövidre zárja a kérést, a régi fájlok pedig megmaradnak -
//összhangban a változatlanul maradt dokumentummal, lógó hivatkozás nélkül.
const setAttachments = (
  request,
  document,
  key = "attachments",
  removeKey = "attachmentsRemoved",
) => {
  let filesToDelete = [];
  if (request.body[removeKey] === "true" && document) {
    filesToDelete = document[key] ?? [];
    request.body[key] = [];
  }
  delete request.body[removeKey];
  if (request.files?.length) {
    const existingAttachments = Object.prototype.hasOwnProperty.call(
      request.body,
      key,
    )
      ? request.body[key]
      : (document?.[key] ?? []);
    request.body[key] = [
      ...existingAttachments,
      ...request.files.map(toPublicUrl),
    ];
  }
  return filesToDelete;
};

const getDocumentById = async (model, id, subjectName = "bejegyzés") => {
  const document = await model.findById(id);
  if (!document) {
    throw new AppError(`Nem található ${subjectName} ilyen azonosítóval!`, 404);
  }
  return document;
};

const checkIsClosed = (isClosed) => {
  if (isClosed) {
    throw new AppError("Ez a bejegyzés már lezárult.", 400);
  }
};

const checkDeadline = (deadline) => {
  if (deadline < new Date()) {
    throw new AppError(
      "A bejegyzésben meghatározott határidő már lejárt.",
      400,
    );
  }
};

const checkVoteSelection = (vote, selectedOption) => {
  const optionExists = vote.optionsAndVotes.some(
    (entry) => entry.option === selectedOption,
  );
  if (!optionExists) {
    throw new AppError(
      `"${selectedOption}" nevű válaszlehetőség nem létezik ennél a szavazásnál.`,
      400,
    );
  }
};

//A bejegyzés OLVASÁSI jogosultságának ellenőrzése: a CASL "read" szabály a
//"Document" subjectre akkor enged, ha a felhasználó a célközönség (audience)
//tagja, a szerző vagy a felelős. FONTOS: DOB (403), így a catchAsync a
//globalErrorHandler-ig továbbítja, és egyúttal megállítja a handlert.
const checkCanRead = (ability, document) => {
  if (!ability.can("read", subject("Document", document.toObject()))) {
    throw new AppError(
      "A bejelentkezett felhasználó nem szerepel a bejegyzés címzettjei között.",
      403,
    );
  }
};

//A SZERKESZTÉSI jogosultság ellenőrzése. Alapból a bejegyzésekre ("Document")
//működik - ahol a CASL "update" szabály a szerzőnek és a felelősnek enged -,
//de a subjectName (és az üzenet) paraméterezhető, így más CASL-subjectre is
//használható (pl. "Comment", ahol a szabály a komment szerzőjének enged).
//FONTOS: DOB (403), így a catchAsync a globalErrorHandler-ig továbbítja, és
//egyúttal megállítja a handlert.
const checkCanUpdate = (
  ability,
  document,
  subjectName = "Document",
  message = "Nincs jogosultságod a bejegyzés módosításához.",
) => {
  if (!ability.can("update", subject(subjectName, document.toObject()))) {
    throw new AppError(message, 403);
  }
};

//A reopen (újranyitás) művelet előfeltétele: csak LEZÁRT bejegyzés nyitható
//újra. DOB (400), ha a bejegyzés nincs lezárva - így a nyitott bejegyzésre
//érkező újranyitás egyértelmű 400-at ad, nem a jogosultsági 403-at.
const checkReopenable = (isClosed) => {
  if (!isClosed) {
    throw new AppError("A bejegyzés nincs lezárva, nem nyitható újra.", 400);
  }
};

//A lezárt bejegyzés ÚJRANYITÁSI jogosultságának ellenőrzése: a CASL "reopen"
//szabály a "Document" subjectre csak az OPEN_CLOSED_INFOS_ROLES (COM/DCOM)
//tagjainak enged, és csak isClosed: true bejegyzésre. (Ezért ezt a checkReopenable
//UTÁN hívjuk: ekkor a doc már biztosan lezárt, így a can() csak a szerepkör
//miatt bukhat el -> tiszta 403.) FONTOS: DOB (403), a catchAsync továbbítja.
const checkCanReopen = (ability, document) => {
  if (!ability.can("reopen", subject("Document", document.toObject()))) {
    throw new AppError(
      "Nincs jogosultságod a bejegyzés újranyitásához.",
      403,
    );
  }
};

//A getter végpontok szűrője: csak azok a bejegyzések, amelyekben a felhasználó
//érintett - szerző, felelős vagy a célközönség (audience) tagja. Az Information
//modellnek "cooperatives" mezője is van (includeCooperatives: true), a
//Recruit/Vote modelleknek nincs.
const relatedToUserFilter = (userId, { includeCooperatives = false } = {}) => {
  const conditions = [
    { author: userId },
    { responsible: userId },
    { "audience.id": userId },
  ];
  if (includeCooperatives) {
    conditions.push({ cooperatives: userId });
  }
  return { $or: conditions };
};

//A kliens által küldött body mezőit a megengedett (whitelist) mezőkre szűri -
//minden más (pl. author, audience, appliedFor, votes, isClosed) eldobódik,
//így a kliens nem hamisíthat szerver-kontrollált mezőket. FONTOS: ezt a
//set*-helperek ELŐTT kell futtatni, hogy a nyers audience/attachments/votes
//kiessen, majd a helperek a biztonságos, szerver-oldali értékeket adják hozzá.
const filterBody = (body, allowedFields) => {
  const filtered = {};
  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      filtered[field] = body[field];
    }
  }
  return filtered;
};

//A felelős (responsible) mező jogosultság-ellenőrzése: a szerző kizárólag
//saját magát jelölheti felelősnek (create és update egyaránt); más
//felhasználót csak az jelölhet ki, akinek van "assign"/"Responsible" joga
//(COMMANDER_ROLES). Ha a body nem tartalmaz responsible-t, nincs teendő.
//FONTOS: tiltott műveletnél DOB (a catchAsync a globalErrorHandler-ig
//továbbítja), így a hívónak nincs dolga a visszatérési értékkel.
const assertResponsibleAllowed = (body, currentUser, ability) => {
  if (!Object.prototype.hasOwnProperty.call(body, "responsible")) {
    return;
  }
  if (
    body.responsible !== currentUser.id &&
    !ability.can("assign", "Responsible")
  ) {
    throw new AppError(
      "Csak saját magadat jelölheted felelősnek, más kijelöléséhez nincs jogosultságod.",
      403,
    );
  }
};

//A téma-szerzőség ellenőrzése (INFORMATIONTOPICS.authors alapján): minden
//beküldött témára meg kell lennie a "create" jogosultságnak. Létrehozáskor és
//szerkesztéskor is fut (szerkesztéskor jogosulatlan témára ne lehessen átírni).
//FONTOS: tiltott témánál DOB (a catchAsync a globalErrorHandler-ig
//továbbítja), így a hívónak nincs dolga a visszatérési értékkel.
const assertTopicsAuthorized = (body, ability) => {
  if (!body.topics) {
    return;
  }
  const topics = Array.isArray(body.topics)
    ? body.topics
    : [body.topics].filter(Boolean);
  const isAuthorizedForAllTopics = topics.every((topic) =>
    ability.can("create", topic),
  );
  if (!isAuthorizedForAllTopics) {
    throw new AppError(
      "Nincs jogosultságod a megadott témához tartozó bejegyzés létrehozásához.",
      403,
    );
  }
};

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export {
  checkDocumentById,
  resolveAudience,
  setAudience,
  setOptionsToVote,
  setAttachments,
  getDocumentById,
  checkIsClosed,
  checkDeadline,
  checkVoteSelection,
  checkCanRead,
  checkCanUpdate,
  checkReopenable,
  checkCanReopen,
  relatedToUserFilter,
  filterBody,
  assertResponsibleAllowed,
  assertTopicsAuthorized,
  deleteUploadedFiles,
};

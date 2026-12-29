/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import Votedata from "../models/votemodel.mjs";
import { catchAsync } from "../utilities/asynchelpers.mjs";
import AppError from "../utilities/apperror.mjs";
import {
  checkDocumentById,
  checkIsClosed,
  checkDeadline,
  checkVoteSelection,
  checkCanRead,
  checkCanUpdate,
  checkReopenable,
  checkCanReopen,
  setAudience,
  setOptionsToVote,
  setAttachments,
  getDocumentById,
  relatedToUserFilter,
  filterBody,
  assertResponsibleAllowed,
  deleteUploadedFiles,
} from "../utilities/controllerhelpers.mjs";
import {
  VOTE_CREATE_FIELDS as CREATE_FIELDS,
  VOTE_UPDATE_FIELDS as UPDATE_FIELDS,
} from "../utilities/fieldwhitelists.mjs";

/*-------------------------------*/
/*HELPER*/
/*-------------------------------*/
//A MÁSOK szavazatának elrejtése
//  - publicity === false (eredmény bizalmas): mások szavazata és a darabszám
//    rejtve (csak az opció-címke + a saját szavazat marad);
//  - isSecret === true (szavazók titkosak): mások kiléte rejtve (voterDetails +
//    votes[].id törölve), de a darabszám (votes hossza) marad.
//A validátor miatt publicity===false csak isSecret===true mellett fordulhat elő.
const sanitizeVote = (voteDocument, currentUserId) => {
  const vote = voteDocument.toObject();
  if (vote.author === currentUserId || vote.responsible === currentUserId)
    return vote;
  const isOwnVote = (entry) => entry.id === currentUserId;
  if (!vote.publicity) {
    vote.optionsAndVotes = (vote.optionsAndVotes ?? []).map((option) => ({
      option: option.option,
      votes: (option.votes ?? [])
        .filter(isOwnVote)
        .map((entry) => ({ id: entry.id, voteTime: entry.voteTime })),
    }));
  } else if (vote.isSecret) {
    vote.optionsAndVotes = (vote.optionsAndVotes ?? []).map((option) => ({
      option: option.option,
      votes: (option.votes ?? []).map((entry) =>
        isOwnVote(entry)
          ? { id: entry.id, voteTime: entry.voteTime }
          : { voteTime: entry.voteTime },
      ),
    }));
  }
  return vote;
};

/*-------------------------------*/
/*ROUTE HANDLERS*/
/*-------------------------------*/
const getAllVote = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query user jogosultság ellenőrzéssel (szerző, felelős vagy címzett) és populate
  const document = await Votedata.find({
    isClosed: false,
    ...relatedToUserFilter(currentUser.id),
  })
    .populate("authorDetails")
    .populate("responsibleDetails")
    .populate("audienceDetails")
    .populate("optionsAndVotes.voterDetails");
  //Response
  response.status(200).json({
    status: "success",
    results: document.length,
    data: {
      document: document.map((vote) => sanitizeVote(vote, currentUser.id)),
    },
  });
});

const getAllClosedVote = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query user jogosultság ellenőrzéssel (szerző, felelős vagy címzett) és populate
  const document = await Votedata.find({
    isClosed: true,
    ...relatedToUserFilter(currentUser.id),
  })
    .populate("authorDetails")
    .populate("responsibleDetails")
    .populate("audienceDetails")
    .populate("optionsAndVotes.voterDetails");
  //Response
  response.status(200).json({
    status: "success",
    results: document.length,
    data: {
      document: document.map((vote) => sanitizeVote(vote, currentUser.id)),
    },
  });
});

const getVoteById = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query user jogosultság ellenőrzéssel (szerző, felelős vagy címzett) és populate
  const document = await Votedata.findOne({
    _id: request.params.id,
    ...relatedToUserFilter(currentUser.id),
  })
    .populate("authorDetails")
    .populate("responsibleDetails")
    .populate("audienceDetails")
    .populate("optionsAndVotes.voterDetails");
  //A nem létező Id kiszűrése
  checkDocumentById(document);
  //Response
  response.status(200).json({
    status: "success",
    data: { document: sanitizeVote(document, currentUser.id) },
  });
});

const createNewVote = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Ability szabályok létrehozása
  const ability = request.ability;
  //Body-ban nem megengedett adatok szűrése key whitelist alapján
  request.body = filterBody(request.body, CREATE_FIELDS);
  //Felelős kijelölésének jogosultság ellenőrzése
  assertResponsibleAllowed(request.body, currentUser, ability);
  //Szerző beállítása
  request.body.author = currentUser.id;
  //Címzettek beállítása
  await setAudience(request.body);
  //Szavazatok beállítása
  await setOptionsToVote(request.body);
  //Csatolmányok beállítása (létrehozáskor nincs törlendő régi fájl)
  setAttachments(request);
  //Database művelet
  const document = await Votedata.create(request.body);
  //Response
  response.status(200).json({
    status: "success",
    data: { document: sanitizeVote(document, currentUser.id) },
  });
});

const updateReadVote = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query
  const vote = await getDocumentById(Votedata, request.params.id);
  //Ability szabályok létrehozása
  const ability = request.ability;
  //A bejegyzés lezárásának ellenőrzése
  checkIsClosed(vote.isClosed);
  //Az olvasási jogosultság ellenőrzése
  checkCanRead(ability, vote);
  //Database művelet
  const document = await Votedata.findByIdAndUpdate(
    request.params.id,
    { $set: { "audience.$[elem].checkTime": new Date() } },
    {
      returnDocument: "after",
      runValidators: true,
      arrayFilters: [{ "elem.id": currentUser.id }],
    },
  );
  //Response
  return response.status(200).json({
    status: "success",
    requestTime: request.requestTime,
    data: { document: sanitizeVote(document, currentUser.id) },
  });
});

const updateVotingVote = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //A kliens által választott válaszlehetőség (opció-címke)
  const selectedOption = request.body.option;
  //Database query
  const vote = await getDocumentById(Votedata, request.params.id);
  //A bejegyzés lezárásának ellenőrzése
  checkIsClosed(vote.isClosed);
  //A bejegyzés határidejének ellenőrzése
  checkDeadline(vote.deadline);
  //Ability szabályok létrehozása
  const ability = request.ability;
  //Az olvasási jogosultság ellenőrzése
  checkCanRead(ability, vote);
  //A választott válaszlehetőség ellenőrzése
  checkVoteSelection(vote, selectedOption);
  //A szavazás rögzítése az adatbázisban a versenyhelyzet kizárásával
  const document = await Votedata.findOneAndUpdate(
    {
      _id: request.params.id,
      "optionsAndVotes.votes.id": { $ne: currentUser.id },
    },
    {
      $push: {
        "optionsAndVotes.$[opt].votes": {
          id: currentUser.id,
          voteTime: new Date(),
        },
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
      arrayFilters: [{ "opt.option": selectedOption }],
    },
  );
  //Kettős jelentkezés esetén hibaüzenet
  if (!document) {
    return next(
      new AppError("A bejelentkezett felhasználó már szavazott.", 400),
    );
  }
  //Response
  return response.status(200).json({
    status: "success",
    requestTime: request.requestTime,
    data: { document: sanitizeVote(document, currentUser.id) },
  });
});

const updateVote = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query
  const vote = await getDocumentById(Votedata, request.params.id);
  //A bejegyzés lezárásának ellenőrzése
  checkIsClosed(vote.isClosed);
  //Ability szabályok létrehozása
  const ability = request.ability;
  //Az olvasási jogosultság ellenőrzése
  checkCanUpdate(ability, vote);
  //Body-ban nem megengedett adatok szűrése key whitelist alapján
  request.body = filterBody(request.body, UPDATE_FIELDS);
  //Felelős kijelölésének jogosultság ellenőrzése
  assertResponsibleAllowed(request.body, currentUser, ability);
  //A törlendő régi fájlokat csak a sikeres DB-írás UTÁN távolítjuk el
  const removedAttachments = setAttachments(request, vote);
  //Címzettek beállítása
  await setAudience(request.body, vote.audience);
  //Szavazatok beállítása
  await setOptionsToVote(request.body, vote.optionsAndVotes);
  //Database művelet
  const document = await Votedata.findByIdAndUpdate(
    request.params.id,
    { $set: request.body },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );
  //A sikeres mentés után töröljük a lemezről az eltávolított csatolmányokat
  await deleteUploadedFiles(removedAttachments);
  //Response
  response.status(200).json({
    status: "success",
    requestTime: request.requestTime,
    data: { document: sanitizeVote(document, currentUser.id) },
  });
});

const reopenVote = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó (a válasz sanitizálásához)
  const currentUser = request.currentUser;
  //Database query
  const vote = await getDocumentById(Votedata, request.params.id);
  //Csak lezárt bejegyzés nyitható újra (különben 400)
  checkReopenable(vote.isClosed);
  //Újranyitási jogosultság ellenőrzése (OPEN_CLOSED_INFOS_ROLES: COM/DCOM)
  checkCanReopen(request.ability, vote);
  //Database művelet - a bejegyzés újranyitása
  const document = await Votedata.findByIdAndUpdate(
    request.params.id,
    { $set: { isClosed: false } },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );
  //Response
  return response.status(200).json({
    status: "success",
    requestTime: request.requestTime,
    data: { document: sanitizeVote(document, currentUser.id) },
  });
});

const closeVote = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó (a válasz sanitizálásához)
  const currentUser = request.currentUser;
  //Database query
  const vote = await getDocumentById(Votedata, request.params.id);
  //Csak nyitott bejegyzés zárható le (ha már lezárt -> 400)
  checkIsClosed(vote.isClosed);
  //Zárási jogosultság: aki szerkesztheti a bejegyzést (szerző/felelős)
  checkCanUpdate(request.ability, vote);
  //Database művelet - a bejegyzés lezárása
  const document = await Votedata.findByIdAndUpdate(
    request.params.id,
    { $set: { isClosed: true } },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );
  //Response
  return response.status(200).json({
    status: "success",
    requestTime: request.requestTime,
    data: { document: sanitizeVote(document, currentUser.id) },
  });
});

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export {
  getAllVote,
  getAllClosedVote,
  getVoteById,
  createNewVote,
  updateReadVote,
  updateVotingVote,
  updateVote,
  closeVote,
  reopenVote,
};

/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import Recruitdata from "../models/recruitmodel.mjs";
import { catchAsync } from "../utilities/asynchelpers.mjs";
import AppError from "../utilities/apperror.mjs";
import {
  checkDocumentById,
  checkIsClosed,
  checkDeadline,
  checkCanRead,
  checkCanUpdate,
  checkReopenable,
  checkCanReopen,
  setAudience,
  setAttachments,
  getDocumentById,
  relatedToUserFilter,
  filterBody,
  assertResponsibleAllowed,
  deleteUploadedFiles,
} from "../utilities/controllerhelpers.mjs";
import {
  RECRUIT_CREATE_FIELDS as CREATE_FIELDS,
  RECRUIT_UPDATE_FIELDS as UPDATE_FIELDS,
} from "../utilities/fieldwhitelists.mjs";

/*-------------------------------*/
/*ROUTE HANDLERS*/
/*-------------------------------*/
const getAllRecruit = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query user jogosultság ellenőrzéssel (szerző, felelős vagy címzett) és populate
  const document = await Recruitdata.find({
    isClosed: false,
    ...relatedToUserFilter(currentUser.id),
  })
    .populate("authorDetails")
    .populate("responsibleDetails")
    .populate("appliedForDetails")
    .populate("audienceDetails");
  //Response
  response.status(200).json({
    status: "success",
    results: document.length,
    data: { document },
  });
});

const getAllClosedRecruit = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query user jogosultság ellenőrzéssel (szerző, felelős vagy címzett) és populate
  const document = await Recruitdata.find({
    isClosed: true,
    ...relatedToUserFilter(currentUser.id),
  })
    .populate("authorDetails")
    .populate("responsibleDetails")
    .populate("appliedForDetails")
    .populate("audienceDetails");
  //Response
  response.status(200).json({
    status: "success",
    results: document.length,
    data: { document },
  });
});

const getRecruitById = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query user jogosultság ellenőrzéssel (szerző, felelős vagy címzett) és populate
  const document = await Recruitdata.findOne({
    _id: request.params.id,
    ...relatedToUserFilter(currentUser.id),
  })
    .populate("authorDetails")
    .populate("responsibleDetails")
    .populate("appliedForDetails")
    .populate("audienceDetails");
  //A nem létező Id kiszűrése
  checkDocumentById(document);
  //Response
  response.status(200).json({
    status: "success",
    data: { document },
  });
});

const createNewRecruit = catchAsync(async (request, response, next) => {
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
  //Csatolmányok beállítása (létrehozáskor nincs törlendő régi fájl)
  setAttachments(request);
  //Database művelet
  const document = await Recruitdata.create(request.body);
  //Response
  response.status(200).json({
    status: "success",
    data: { document },
  });
});

const updateReadRecruit = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query
  const recruit = await getDocumentById(Recruitdata, request.params.id);
  //A bejegyzés lezárásának ellenőrzése
  checkIsClosed(recruit.isClosed);
  //Ability szabályok létrehozása
  const ability = request.ability;
  //Az olvasási jogosultság ellenőrzése
  checkCanRead(ability, recruit);
  //Database művelet
  const document = await Recruitdata.findByIdAndUpdate(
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
    data: { document },
  });
});

const updateApplyRecruit = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query
  const recruit = await getDocumentById(Recruitdata, request.params.id);
  //A bejegyzés lezárásának ellenőrzése
  checkIsClosed(recruit.isClosed);
  //A bejegyzés határidejének ellenőrzése
  checkDeadline(recruit.deadline);
  //Ability szabályok létrehozása
  const ability = request.ability;
  //Az olvasási jogosultság ellenőrzése
  checkCanRead(ability, recruit);
  //A jelentkezés rögzítése az adatbázisban a versenyhelyzet kizárásával
  const document = await Recruitdata.findOneAndUpdate(
    {
      _id: request.params.id,
      "appliedFor.id": { $ne: currentUser.id },
    },
    {
      $push: {
        appliedFor: { id: currentUser.id, applyTime: new Date() },
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );
  //Kettős jelentkezés esetén hibaüzenet
  if (!document) {
    return next(
      new AppError("A bejelentkezett felhasználó már jelentkezett ide.", 400),
    );
  }
  //Response
  return response.status(200).json({
    status: "success",
    requestTime: request.requestTime,
    data: { document },
  });
});

const updateRecruit = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query
  const recruit = await getDocumentById(Recruitdata, request.params.id);
  //A bejegyzés lezárásának ellenőrzése
  checkIsClosed(recruit.isClosed);
  //Ability szabályok létrehozása
  const ability = request.ability;
  //Az olvasási jogosultság ellenőrzése
  checkCanUpdate(ability, recruit);
  //Body-ban nem megengedett adatok szűrése key whitelist alapján
  request.body = filterBody(request.body, UPDATE_FIELDS);
  //Felelős kijelölésének jogosultság ellenőrzése
  assertResponsibleAllowed(request.body, currentUser, ability);
  //A törlendő régi fájlokat csak a sikeres DB-írás UTÁN távolítjuk el
  const removedAttachments = setAttachments(request, recruit);
  //Címzettek beállítása
  await setAudience(request.body, recruit.audience);
  //Database művelet
  const document = await Recruitdata.findByIdAndUpdate(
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
    data: { document },
  });
});

const reopenRecruit = catchAsync(async (request, response, next) => {
  //Database query
  const recruit = await getDocumentById(Recruitdata, request.params.id);
  //Csak lezárt bejegyzés nyitható újra (különben 400)
  checkReopenable(recruit.isClosed);
  //Újranyitási jogosultság ellenőrzése (OPEN_CLOSED_INFOS_ROLES: COM/DCOM)
  checkCanReopen(request.ability, recruit);
  //Database művelet - a bejegyzés újranyitása
  const document = await Recruitdata.findByIdAndUpdate(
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
    data: { document },
  });
});

const closeRecruit = catchAsync(async (request, response, next) => {
  //Database query
  const recruit = await getDocumentById(Recruitdata, request.params.id);
  //Csak nyitott bejegyzés zárható le (ha már lezárt -> 400)
  checkIsClosed(recruit.isClosed);
  //Zárási jogosultság: aki szerkesztheti a bejegyzést (szerző/felelős)
  checkCanUpdate(request.ability, recruit);
  //Database művelet - a bejegyzés lezárása
  const document = await Recruitdata.findByIdAndUpdate(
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
    data: { document },
  });
});

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export {
  getAllRecruit,
  getAllClosedRecruit,
  getRecruitById,
  createNewRecruit,
  updateReadRecruit,
  updateApplyRecruit,
  updateRecruit,
  closeRecruit,
  reopenRecruit,
};

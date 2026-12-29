/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import Informationdata from "../models/informationmodel.mjs";
import { catchAsync } from "../utilities/asynchelpers.mjs";
import {
  checkDocumentById,
  checkIsClosed,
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
  assertTopicsAuthorized,
  deleteUploadedFiles,
} from "../utilities/controllerhelpers.mjs";
import {
  INFORMATION_CREATE_FIELDS as CREATE_FIELDS,
  INFORMATION_UPDATE_FIELDS as UPDATE_FIELDS,
} from "../utilities/fieldwhitelists.mjs";

/*-------------------------------*/
/*ROUTE HANDLERS*/
/*-------------------------------*/
const getAllInformation = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query user jogosultság ellenőrzéssel (szerző, felelős vagy címzett) és populate
  const document = await Informationdata.find({
    isClosed: false,
    ...relatedToUserFilter(currentUser.id, { includeCooperatives: true }),
  })
    .populate("authorDetails")
    .populate("responsibleDetails")
    .populate("cooperativesDetails")
    .populate("audienceDetails");
  //Response
  response.status(200).json({
    status: "success",
    results: document.length,
    data: { document },
  });
});

const getAllClosedInformation = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query user jogosultság ellenőrzéssel (szerző, felelős vagy címzett) és populate
  const document = await Informationdata.find({
    isClosed: true,
    ...relatedToUserFilter(currentUser.id, { includeCooperatives: true }),
  })
    .populate("authorDetails")
    .populate("responsibleDetails")
    .populate("cooperativesDetails")
    .populate("audienceDetails");
  //Response
  response.status(200).json({
    status: "success",
    results: document.length,
    data: { document },
  });
});

const getInformationById = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query user jogosultság ellenőrzéssel (szerző, felelős vagy címzett) és populate
  const document = await Informationdata.findOne({
    _id: request.params.id,
    ...relatedToUserFilter(currentUser.id, { includeCooperatives: true }),
  })
    .populate("authorDetails")
    .populate("responsibleDetails")
    .populate("cooperativesDetails")
    .populate("audienceDetails");
  //A nem létező Id kiszűrése
  checkDocumentById(document);
  //Response
  response.status(200).json({
    status: "success",
    data: { document },
  });
});

const createNewInformation = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Ability szabályok létrehozása
  const ability = request.ability;
  //Body-ban nem megengedett adatok szűrése key whitelist alapján
  request.body = filterBody(request.body, CREATE_FIELDS);
  //Téma szerzőség jogosultság ellenőrzése
  assertTopicsAuthorized(request.body, ability);
  //Felelős kijelölésének jogosultság ellenőrzése
  assertResponsibleAllowed(request.body, currentUser, ability);
  //Szerző beállítása
  request.body.author = currentUser.id;
  //Címzettek beállítása
  await setAudience(request.body);
  //Csatolmányok beállítása (létrehozáskor nincs törlendő régi fájl)
  setAttachments(request);
  //Database művelet
  const document = await Informationdata.create(request.body);
  //Response
  response.status(200).json({
    status: "success",
    data: { document },
  });
});

const updateReadInformation = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query
  const info = await getDocumentById(Informationdata, request.params.id);
  //A bejegyzés lezárásának ellenőrzése
  checkIsClosed(info.isClosed);
  //Ability szabályok létrehozása
  const ability = request.ability;
  //Az olvasási jogosultság ellenőrzése
  checkCanRead(ability, info);
  //Database művelet
  const document = await Informationdata.findByIdAndUpdate(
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

const updateInformation = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Database query
  const info = await getDocumentById(Informationdata, request.params.id);
  //A bejegyzés lezárásának ellenőrzése
  checkIsClosed(info.isClosed);
  //Ability szabályok létrehozása
  const ability = request.ability;
  //A frissítési jogosultság ellenőrzése
  checkCanUpdate(ability, info);
  //Body-ban nem megengedett adatok szűrése key whitelist alapján
  request.body = filterBody(request.body, UPDATE_FIELDS);
  //Téma szerzőség jogosultság ellenőrzése
  assertTopicsAuthorized(request.body, ability);
  //Felelős kijelölésének jogosultság ellenőrzése
  assertResponsibleAllowed(request.body, currentUser, ability);
  //Csatolmányok beállítása - a törlendő régi fájlokat csak a sikeres DB-írás
  //UTÁN távolítjuk el (lásd lentebb), hogy hiba esetén ne vesszenek el.
  const removedAttachments = setAttachments(request, info);
  //Címzettek beállítása
  await setAudience(request.body, info.audience);
  //Database művelet
  const document = await Informationdata.findByIdAndUpdate(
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

const reopenInformation = catchAsync(async (request, response, next) => {
  //Database query
  const info = await getDocumentById(Informationdata, request.params.id);
  //Csak lezárt bejegyzés nyitható újra (különben 400)
  checkReopenable(info.isClosed);
  //Újranyitási jogosultság ellenőrzése (OPEN_CLOSED_INFOS_ROLES: COM/DCOM)
  checkCanReopen(request.ability, info);
  //Database művelet - a bejegyzés újranyitása
  const document = await Informationdata.findByIdAndUpdate(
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

const closeInformation = catchAsync(async (request, response, next) => {
  //Database query
  const info = await getDocumentById(Informationdata, request.params.id);
  //Csak nyitott bejegyzés zárható le (ha már lezárt -> 400)
  checkIsClosed(info.isClosed);
  //Zárási jogosultság: aki szerkesztheti a bejegyzést (szerző/felelős)
  checkCanUpdate(request.ability, info);
  //Database művelet - a bejegyzés lezárása
  const document = await Informationdata.findByIdAndUpdate(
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
  getAllInformation,
  getAllClosedInformation,
  getInformationById,
  createNewInformation,
  updateReadInformation,
  updateInformation,
  closeInformation,
  reopenInformation,
};

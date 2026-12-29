/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import Userdata from "../models/usermodel.mjs";
import { catchAsync } from "../utilities/asynchelpers.mjs";
import AppError from "../utilities/apperror.mjs";
import { subject } from "../utilities/abilities.mjs";
import { DEMO_MODE, DEV_MODE } from "../utilities/constants.mjs";
import { filterBody } from "../utilities/controllerhelpers.mjs";
import {
  USER_CREATE_FIELDS,
  USER_UPDATE_FIELDS,
} from "../utilities/fieldwhitelists.mjs";
import { packRules } from "@casl/ability/extra";

/*-------------------------------*/
/*HELPER FÜGGVÉNYEK              */
/*-------------------------------*/
//A bejelentkezett (NTLM-mel azonosított) usert adja vissza Userdata
//dokumentumként - ezt használja a getLoggedInUser route handler, és
//máshonnan is (pl. informationcontroller.mjs: updateReadInformation),
//ahol a "jelenlegi user" szükséges, nem a HTTP válasz maga.
//catchAsync-be csomagolt handlerből hívva a dobott AppError automatikusan
//a globalErrorHandlerhez jut.
//FONTOS: a valódi "request.ntlm.UserName" helyett jelenleg egy fix
//teszt-usernevet ("pj888888") használunk, amíg nincs éles NTLM-kliens
//teszt - cseréld vissza, ha ez elérhető.
const getCurrentUser = async (request) => {
  //Request-szintű memoizálás: egy kérésen belül csak EGYSZER kérdezzük le a
  //DB-usert; a további hívások (akár több handler-helper is hívhatja) a már
  //feloldott példányt adják vissza. Csak a SIKERES feloldást cache-eljük - a
  //401/404 esetek továbbra is minden híváskor dobnak.
  if (request.currentUser) {
    return request.currentUser;
  }
  //A keresett username meghatározása:
  //- DEMO_MODE: fix demó-user az env-ből (DEMO_USERNAME) - publikus tárhelyen
  //  nincs valódi NTLM-azonosítás (lásd ntlm.mjs demoNtlmAuth).
  //- egyébként: NTLM-azonosítás szükséges. FONTOS: jelenleg teszt-fallbackként
  //  egy fix usernevet keresünk, amíg nincs éles NTLM-kliens teszt - éles előtt
  //  cseréld a "request.ntlm.UserName"-re.
  let username;
  if (DEMO_MODE) {
    username = process.env.DEMO_USERNAME;
  } else if (DEV_MODE) {
    username =
      /* pj888888, aa111111, mj666666, pt777777, nj1391jf */ "nj1391jf";
  } else {
    if (!request.ntlm?.UserName) {
      throw new AppError("A bejelentkezett felhasználó nem azonosítható.", 401);
    }
    username =
      /* pj888888, aa111111, mj666666, pt777777, nj1391jf */ "nj1391jf";
  }
  if (!username) {
    throw new AppError("A bejelentkezett felhasználó nem azonosítható.", 401);
  }
  const user = await Userdata.findOne({ username });
  if (!user) {
    throw new AppError(
      "A bejelentkezett felhasználó nincs rögzítve a rendszerben.",
      404,
    );
  }
  request.currentUser = user;
  return user;
};

/*-------------------------------*/
/*ROUTE HANDLERS                 */
/*-------------------------------*/
const getAllUsers = catchAsync(async (request, response, next) => {
  //Database query
  const document = await Userdata.find();
  //Response
  response.status(200).json({
    status: "success",
    results: document.length,
    data: { document },
  });
});

const getLoggedInUser = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése
  const user = request.currentUser;
  //Ability szabályok létrehozása
  const ability = request.ability;
  //Az ability szabályok csatolása
  const document = {
    ...user.toObject(),
    abilityRules: packRules(ability.rules),
  };
  //Response
  response.status(200).json({
    status: "success",
    results: 1,
    data: { document: [document] },
  });
});

const createNewUser = catchAsync(async (request, response, next) => {
  //Ability szabályok létrehozása
  const ability = request.ability;
  if (!ability.can("create", "User")) {
    return next(
      new AppError("Nincs jogosultságod felhasználó létrehozásához.", 403),
    );
  }
  //Body-ban nem megengedett adatok szűrése key whitelist alapján (mass-assignment
  //védelem: pl. kliens által beküldött _id vagy position nem érvényesül).
  request.body = filterBody(request.body, USER_CREATE_FIELDS);
  //Database művelet
  const document = await Userdata.create(request.body);
  //Response
  response.status(200).json({
    status: "success",
    data: { document },
  });
});

const updateUser = catchAsync(async (request, response, next) => {
  const targetUser = await Userdata.findById(request.params.id);
  if (!targetUser) {
    return next(new AppError("No document found with that ID!", 404));
  }
  const ability = request.ability;

  //Body-ban nem megengedett adatok szűrése key whitelist alapján (mass-assignment
  //védelem: _id/position/timestamps nem írható kliensből). A mezőnkénti
  //jogosultságot a lenti CASL-ellenőrzés dönti el.
  request.body = filterBody(request.body, USER_UPDATE_FIELDS);

  //Mezőszintű + rekordszintű jogosultság-ellenőrzés (abilities.mjs): mindenki
  //csak a SAJÁT alap adatait módosíthatja, a USER_EDITOR_ROLES (COM/DCOM/PERS)
  //viszont bármely felhasználó bármely mezőjét. A feltétel (_id) kiértékeléséhez
  //a cél-user instance-t kell átadni a subject()-nek, nem a puszta típust.
  const forbiddenField = Object.keys(request.body).find(
    (field) => !ability.can("update", subject("User", targetUser), field),
  );
  if (forbiddenField) {
    return next(
      new AppError(
        `Nincs jogosultságod a(z) "${forbiddenField}" mező módosításához.`,
        403,
      ),
    );
  }

  const document = await Userdata.findByIdAndUpdate(
    request.params.id,
    { $set: request.body },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );
  response.status(200).json({
    status: "success",
    requestTime: request.requestTime,
    data: { document },
  });
});

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export {
  getAllUsers,
  getLoggedInUser,
  createNewUser,
  updateUser,
  getCurrentUser,
};

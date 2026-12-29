/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import ntlmAuth from "./ntlm.mjs";
import { catchAsync } from "./asynchelpers.mjs";
import { getCurrentUser } from "../controllers/usercontroller.mjs";
import { defineAbilityFor } from "./abilities.mjs";

/*-------------------------------*/
/*AZONOSÍTÁS (MIDDLEWARE)        */
/*-------------------------------*/
//Feloldja a bejelentkezett (NTLM-mel azonosított) DB-usert, és a requestre
//teszi (request.currentUser), valamint az ebből épített CASL ability-t is
//(request.ability) - így a handlereknek nem kell ismételten meghívniuk a
//getCurrentUser-t / defineAbilityFor-t. A getCurrentUser request-szinten
//memoizál, így ha egy helper vagy handler később mégis hívja, nem indul újabb
//DB-lekérdezés. Dobott AppError (401/404) a catchAsync révén a
//globalErrorHandlerig jut.
const loadCurrentUser = catchAsync(async (request, response, next) => {
  const currentUser = await getCurrentUser(request);
  request.currentUser = currentUser;
  request.ability = defineAbilityFor(currentUser);
  next();
});

//Az ntlmAuth és a loadCurrentUser EGYETLEN láncként - hogy a kettő ne
//csúszhasson szét (a handlerek a request.currentUser/request.ability meglétére
//támaszkodnak, ezért a kettőt mindig együtt kell beiktatni). A csak NTLM-
//azonosítást igénylő, user-feloldást NEM igénylő végpontok (pl. publikus
//listázók) továbbra is a sima ntlmAuth-ot használják.
const authenticate = [ntlmAuth, loadCurrentUser];

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export { loadCurrentUser, authenticate };

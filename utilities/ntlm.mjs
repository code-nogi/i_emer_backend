/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import ntlm from "express-ntlm";
import { DEMO_MODE } from "./constants.mjs";

/*-------------------------------*/
/*NTLM MIDDLEWARE                */
/*-------------------------------*/
//A bejelentkezett Windows-user azonosítására.
//FONTOS: nincs "domaincontroller" megadva, ezért ún. opportunista módban fut -
//a kliens böngésző által küldött usernevet ELFOGADJA jelszó-ellenőrzés
//nélkül. Ez azokon a végpontokon elég, amik csak azonosításra használják
//(pl. "/users/me", vagy egy bejegyzés "olvasottá jelölése"), nem
//hitelesítési határként funkcionál.
//Egyetlen közös példány, hogy minden route ugyanazt a kapcsolat-cache-t
//használja, ne jöjjön létre több független NTLM middleware-állapot.
const realNtlmAuth = ntlm({
  //debug: (...args) => serverLog(args.join(" ")),
});

//DEMO módú bypass: publikus tárhelyen a böngésző NEM végez NTLM handshake-et,
//így a valódi express-ntlm ott csak végtelen 401-WWW-Authenticate kört adna.
//Helyette egy stub, ami a fix demó-user nevét (DEMO_USERNAME) teszi a requestre
//(request.ntlm.UserName) - így a lánc többi tagja (loadCurrentUser,
//getCurrentUser) és a plain-ntlm mountok (pl. /uploads) változatlanul működnek.
const demoNtlmAuth = (request, response, next) => {
  request.ntlm = { UserName: process.env.DEMO_USERNAME };
  next();
};

//Ugyanaz a kód mindkét környezetben; a különbséget egyetlen env-flag adja.
const ntlmAuth = DEMO_MODE ? demoNtlmAuth : realNtlmAuth;

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export default ntlmAuth;

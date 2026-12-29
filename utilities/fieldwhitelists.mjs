/*-------------------------------*/
/*BODY WHITELIST-EK (végpontonként)*/
/*-------------------------------*/
//Végpontonként azok a mezők, amelyeket a kliens body-jából EGYÁLTALÁN
//elfogadunk (mass-assignment védelem). Minden más (author, audience,
//appliedFor, votes, isClosed stb.) eldobódik; a biztonságos, szerver-oldali
//értékeket a controller/helperek állítják elő. FONTOS: a szűrést (filterBody)
//a set*-helperek ELŐTT kell futtatni, hogy a nyers audience/attachments/votes
//kiessen, majd a helperek a biztonságos változatot adják hozzá.
//
//Megjegyzés: ez bemenet-/mass-assignment védelem (minden felhasználóra
//ugyanaz), nem jogosultság - ezért külön modulban van, nem a CASL
//abilities.mjs-ben. A konkrét érték jogosultság-ellenőrzése (pl. responsible,
//topics) a controllerekben/helperekben történik.

/*-------------------------------*/
/*INFORMATION                    */
/*-------------------------------*/
//A responsible benne van, de külön jogosultság-ellenőrzés
//(assertResponsibleAllowed) dönti el, elfogadható-e a konkrét érték.
const INFORMATION_CREATE_FIELDS = [
  "type",
  "title",
  "topics",
  "description",
  "cooperatives",
  "responsible",
  "audienceGroup",
  "customaudience",
];
const INFORMATION_UPDATE_FIELDS = [
  "type",
  "title",
  "topics",
  "description",
  "cooperatives",
  "responsible",
  "audienceGroup",
  "customaudience",
  "attachmentsRemoved",
];

/*-------------------------------*/
/*RECRUIT                        */
/*-------------------------------*/
//Az appliedFor-t a create sem fogadja el a klienstől - azt kizárólag az
//updateApplyRecruit ($push) írhatja.
const RECRUIT_CREATE_FIELDS = [
  "type",
  "title",
  "description",
  "publicity",
  "responsible",
  "audienceGroup",
  "customaudience",
  "deadline",
];
const RECRUIT_UPDATE_FIELDS = [
  "type",
  "title",
  "description",
  "publicity",
  "responsible",
  "audienceGroup",
  "customaudience",
  "deadline",
  "attachmentsRemoved",
];

/*-------------------------------*/
/*VOTE                           */
/*-------------------------------*/
//Az optionsAndVotes benne van (opció-címkék JSON-ként), de a setOptionsToVote
//kiszűri belőle a klienstől érkező votes-ot.
const VOTE_CREATE_FIELDS = [
  "type",
  "title",
  "description",
  "publicity",
  "isSecret",
  "responsible",
  "audienceGroup",
  "customaudience",
  "deadline",
  "optionsAndVotes",
];
const VOTE_UPDATE_FIELDS = [
  "type",
  "title",
  "description",
  "publicity",
  "isSecret",
  "responsible",
  "audienceGroup",
  "customaudience",
  "deadline",
  "optionsAndVotes",
  "attachmentsRemoved",
];

/*-------------------------------*/
/*COMMENT                        */
/*-------------------------------*/
//Létrehozáskor a szerzőt (commentAuthor) a szerver kényszeríti, ezért az nincs
//a whitelistben. Szerkesztéskor csak a szöveg, a visszavonás és a melléklet-
//eltávolítás engedett - a commentAuthor/commentAnchor/commentAnchorType/
//commentParent nem írható át (nem lehet más kommentjét "ellopni" vagy
//áthorgonyozni).
const COMMENT_CREATE_FIELDS = [
  "commentAnchor",
  "commentAnchorType",
  "commentParent",
  "commentText",
];
const COMMENT_UPDATE_FIELDS = [
  "commentText",
  "isCancelled",
  "commentAttachmentsRemoved",
];

/*-------------------------------*/
/*USER                           */
/*-------------------------------*/
//A "position" (beosztás megnevezése) szerver-oldalon, a "role"-ból származik
//(usermodel pre-save/pre-update hook), ezért NEM fogadjuk el a klienstől. Az
//"_id" és a timestamps szintén kizárt (nincs a listában). A mezőnkénti
//jogosultságot (ki melyik mezőt írhatja) az updateUser CASL-ellenőrzése dönti el.
const USER_CREATE_FIELDS = [
  "username",
  "role",
  "rank",
  "firstname",
  "middlename",
  "lastname",
  "iconKey",
  "iconColor",
];
const USER_UPDATE_FIELDS = [
  "username",
  "role",
  "rank",
  "firstname",
  "middlename",
  "lastname",
  "iconKey",
  "iconColor",
];

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export {
  INFORMATION_CREATE_FIELDS,
  INFORMATION_UPDATE_FIELDS,
  RECRUIT_CREATE_FIELDS,
  RECRUIT_UPDATE_FIELDS,
  VOTE_CREATE_FIELDS,
  VOTE_UPDATE_FIELDS,
  COMMENT_CREATE_FIELDS,
  COMMENT_UPDATE_FIELDS,
  USER_CREATE_FIELDS,
  USER_UPDATE_FIELDS,
};

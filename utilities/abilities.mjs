/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import { AbilityBuilder, createMongoAbility } from "@casl/ability";
import { INFORMATIONTOPICS } from "./constants.mjs";

/* ----------------------------- */
/* CONSTANTS                     */
/* ----------------------------- */
const COMMANDER_ROLES = ["COM", "DCOM"];
const USER_EDITOR_ROLES = ["COM", "DCOM", "PERS"];
const PRESENTATION_CREATOR_ROLES = ["COM", "DCOM", "TPO"];
const OPEN_CLOSED_INFOS_ROLES = ["COM", "DCOM"];

/*-------------------------------*/
/*ABILITY DEFINÍCIÓ              */
/*-------------------------------*/
const defineAbilityFor = (user) => {
  const { can, build } = new AbilityBuilder(createMongoAbility);

  if (user) {
    //LÉTREHOZÁS (téma) - a bejegyzés témájához tartozó szerzői jogosultság
    //(constants.mjs: INFORMATIONTOPICS.authors) alapján.
    Object.entries(INFORMATIONTOPICS).forEach(([topicKey, topic]) => {
      if (topic.authors.includes(user.role)) {
        can("create", topicKey);
      }
    });

    //OLVASÁS - a célközönség (audience) tagja, a szerző vagy a felelős
    //olvashatja a bejegyzést.
    can("read", "Document", { "audience.id": user.id });
    can("read", "Document", { author: user.id });
    can("read", "Document", { responsible: user.id });

    //SZERKESZTÉS - a szerző vagy a felelős szerkesztheti a bejegyzést.
    can("update", "Document", { author: user.id });
    can("update", "Document", { responsible: user.id });

    //FELHASZNÁLÓ - mindenki CSAK a SAJÁT alap adatait módosíthatja; a
    //USER_EDITOR_ROLES (COM/DCOM/PERS) viszont felhasználót hozhat létre, és
    //bármely felhasználó bármely adatát módosíthatja (a rangot és a
    //beosztást is).
    if (USER_EDITOR_ROLES.includes(user.role)) {
      can("create", "User");
      can("update", "User");
    } else {
      can(
        "update",
        "User",
        ["lastname", "firstname", "middlename", "iconKey", "iconColor"],
        { _id: user.id },
      );
    }

    //FELELŐS KIJELÖLÉSE - csak a parancsnok és helyettese jelölhet felelőst.
    if (COMMANDER_ROLES.includes(user.role)) {
      can("assign", "Responsible");
    }

    //LEZÁRT BEJEGYZÉS ÚJRANYITÁSA - a már lezárt (isClosed: true) info/recruit/
    //vote bejegyzéseket csak az OPEN_CLOSED_INFOS_ROLES (COM/DCOM) nyithatja
    //újra. A feltétel (isClosed: true) biztosítja, hogy a "reopen" csak valóban
    //lezárt bejegyzésre értelmezhető; mindhárom típus a "Document" subjecten
    //keresztül megy, így egy szabály mindet lefedi.
    if (OPEN_CLOSED_INFOS_ROLES.includes(user.role)) {
      can("reopen", "Document", { isClosed: true });
    }

    //PREZENTÁCIÓ EXPORT - a célközönség-prezentáció sok felhasználó több
    //bejegyzését aggregálja egy audienceGroup-ra (vezetői tájékoztató), ezért
    //csak a parancsnok és helyettese, illetve a TPO exportálhatja.
    if (PRESENTATION_CREATOR_ROLES.includes(user.role)) {
      can("export", "Presentation");
    }

    //KOMMENT - bárki hozzászólhat, de csak a saját kommentjét szerkesztheti.
    can("create", "Comment");
    can("update", "Comment", { commentAuthor: user.id });
  }

  return build();
};

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export { defineAbilityFor };
export { subject, ForbiddenError } from "@casl/ability";

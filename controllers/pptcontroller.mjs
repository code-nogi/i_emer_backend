/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import pptxgen from "pptxgenjs";
import path from "path";
import { fileURLToPath } from "url";
import Informationdata from "../models/informationmodel.mjs";
import Recruitdata from "../models/recruitmodel.mjs";
import Votedata from "../models/votemodel.mjs";
import { catchAsync } from "../utilities/asynchelpers.mjs";
import AppError from "../utilities/apperror.mjs";
import { INFORMATIONTOPICS, USER_RANKS } from "../utilities/constants.mjs";
import { resolveAudience } from "../utilities/controllerhelpers.mjs";

/*-------------------------------*/
/*GLOBAL VARIABLES               */
/*-------------------------------*/
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LOGO_PATH = path.join(__dirname, "../i-emer_logo.png");

const ICON_PATH = {
  information: path.join(__dirname, "../info_icon.png"),
  recruitment: path.join(__dirname, "../recruit_icon.png"),
  vote: path.join(__dirname, "../vote_icon.png"),
};

/*-------------------------------*/
/*PPT SEGÉDFÜGGVÉNYEK            */
/*-------------------------------*/
//FONTOS: a user hiányozhat (pl. a responsibleDetails virtual null, ha a
//felelősként beállított felhasználót időközben törölték) - ilyenkor null-t
//adunk vissza, hogy az export ne omoljon össze. A hívók (describeDocument)
//üres/null értéknél egyszerűen kihagyják az adott sort.
const getFullName = (user, isUpperCase = true) => {
  if (!user) {
    return null;
  }
  //A user.rank a rang KULCSA (pl. "őrgy" / "clvl") - a megjelenítéshez a
  //USER_RANKS-ból a nevét képezzük (pl. "őrnagy" / "C-szintű vezető"). Ha a
  //kulcshoz nincs név (pl. elavult adat), visszaesünk a nyers kulcsra.
  const rankName = user.rank ? (USER_RANKS[user.rank] ?? user.rank) : "";
  const fullName = `${user.lastname} ${user.firstname}${user.middlename ? " " + user.middlename : ""}${rankName ? " " + rankName : ""}`;
  return isUpperCase ? fullName.toUpperCase() : fullName;
};

const getAffectedDocuments = async (audienceIds) => {
  const query = { isClosed: false, "audience.id": { $in: audienceIds } };
  const [informations, recruits, votes] = await Promise.all([
    Informationdata.find(query).populate("responsibleDetails"),
    Recruitdata.find(query).populate("responsibleDetails"),
    Votedata.find(query).populate("responsibleDetails"),
  ]);
  return [...informations, ...recruits, ...votes];
};

const describeDocument = (document) => {
  let lines = [];
  if (document.type === "information") {
    const topics = (document.topics ?? [])
      .map((topic) => INFORMATIONTOPICS[topic]?.name ?? topic)
      .join(", ");
    topics && lines.push(`Téma: ${topics}`);
  }
  const responsible = getFullName(document.responsibleDetails);
  responsible && lines.push(`Felelős: ${responsible}`);
  const deadline = document.deadline
    ? new Date(document.deadline).toLocaleString("hu-HU")
    : null;
  deadline && lines.push(`Határidő: ${deadline}`);
  document.description && lines.push(document.description);
  return lines;
};

const addSlideHeader = (slide, document) => {
  slide.addImage({ path: LOGO_PATH, x: "5%", y: 0.25, w: 0.7, h: 0.7 });
  slide.addImage({
    path: ICON_PATH[document.type],
    x: "88%",
    y: 0.35,
    w: 0.6,
    h: 0.6,
  });
  slide.addText("I-EMER", {
    x: "4.8%",
    y: 0.85,
    w: 0.8,
    h: 0.2,
    fontSize: 11,
    fontFace: "Poppins",
    bold: true,
    color: "C51111",
  });
  slide.addText(document.title, {
    x: 1.5,
    y: 0.6,
    w: "70%",
    fontSize: 28,
    fontFace: "Poppins",
    bold: true,
    align: "center",
    valign: "middle",
    color: "263044",
  });
  slide.addShape("rect", {
    x: "5%",
    y: 1.1,
    w: "90%",
    h: 0.02,
    fill: { color: "263044" },
    line: { color: "263044" },
  });
};

const addSlideFooter = (slide, pageNumber, totalPages, currentUser) => {
  slide.addText(new Date().toLocaleString("hu-HU"), {
    x: "4.8%",
    y: "93%",
    w: 3,
    fontSize: 11,
    fontFace: "Poppins",
    color: "263044",
  });
  slide.addText(`${pageNumber} / ${totalPages}`, {
    x: "35%",
    y: "93%",
    w: "30%",
    fontSize: 11,
    fontFace: "Poppins",
    align: "center",
    color: "263044",
  });
  slide.addText(getFullName(currentUser, false), {
    x: "60%",
    y: "93%",
    w: "35%",
    fontSize: 11,
    fontFace: "Poppins",
    align: "right",
    color: "263044",
  });
  slide.addShape("rect", {
    x: "5%",
    y: "90%",
    w: "90%",
    h: 0.02,
    fill: { color: "263044" },
    line: { color: "263044" },
  });
};

const buildPresentation = (documents, currentUser) => {
  const presentation = new pptxgen();
  const firstSlide = presentation.addSlide();
  firstSlide.addImage({
    path: ICON_PATH.information,
    x: "30%",
    y: 1,
    w: "10%",
    h: "17%",
  });
  firstSlide.addImage({
    path: ICON_PATH.recruitment,
    x: "45%",
    y: 1,
    w: "10%",
    h: "17%",
  });
  firstSlide.addImage({
    path: ICON_PATH.vote,
    x: "60%",
    y: 1,
    w: "10%",
    h: "17%",
  });
  firstSlide.addText(
    `NAPI TÁJÉKOZTATÓ\n\n${new Date().toLocaleString("hu-HU")}`,
    {
      x: 0.5,
      y: 2.5,
      w: "90%",
      h: "60%",
      fontSize: 30,
      fontFace: "Poppins",
      color: "263044",
      bold: true,
      align: "center",
      valign: "top",
    },
  );
  documents.forEach((document, index) => {
    const slide = presentation.addSlide();
    const lines = describeDocument(document);
    addSlideHeader(slide, document);
    addSlideFooter(slide, index + 1, documents.length, currentUser);
    slide.addText(lines.join("\n\n"), {
      x: 0.5,
      y: 1.25,
      w: "90%",
      h: "60%",
      fontSize: 16,
      fontFace: "Poppins",
      valign: "top",
    });
  });
  const lastSlide = presentation.addSlide();
  lastSlide.addImage({
    path: ICON_PATH.information,
    x: "30%",
    y: 1,
    w: "10%",
    h: "17%",
  });
  lastSlide.addImage({
    path: ICON_PATH.recruitment,
    x: "45%",
    y: 1,
    w: "10%",
    h: "17%",
  });
  lastSlide.addImage({
    path: ICON_PATH.vote,
    x: "60%",
    y: 1,
    w: "10%",
    h: "17%",
  });
  lastSlide.addText("KÖSZÖNÖM A FIGYELMET!", {
    x: 0.5,
    y: 2.5,
    w: "90%",
    h: "60%",
    fontSize: 30,
    fontFace: "Poppins",
    color: "263044",
    bold: true,
    align: "center",
    valign: "top",
  });
  return presentation;
};

/*-------------------------------*/
/*ROUTE HANDLERS                 */
/*-------------------------------*/
const createAudiencePresentation = catchAsync(
  async (request, response, next) => {
    //JOGOSULTSÁG: a célközönség-prezentáció sok user adatait aggregálja, ezért
    //csak az exportálhat, akinek van "export"/"Presentation" joga (parancsnok
    //és helyettese) - így nem kérhető le bármilyen audienceGroup tartalma
    //olyan felhasználó által, aki annak nem címzettje.
    const currentUser = request.currentUser;
    const ability = request.ability;
    if (!ability.can("export", "Presentation")) {
      return next(
        new AppError("Nincs jogosultságod prezentáció exportálásához.", 403),
      );
    }

    if (!request.body.audienceGroup) {
      return next(
        new AppError(
          "A célközönség csoportját (audienceGroup) meg kell adni.",
          400,
        ),
      );
    }

    const resolvedAudience = await resolveAudience(request.body);
    const audienceIds = resolvedAudience.map((entry) => entry.id);
    if (audienceIds.length === 0) {
      return next(
        new AppError(
          "A megadott célközönséghez (audienceGroup/customaudience) nem tartozik felhasználó.",
          400,
        ),
      );
    }

    const documents = await getAffectedDocuments(audienceIds);
    if (documents.length === 0) {
      return next(
        new AppError(
          "Nincs érintett, nyitott bejegyzés a megadott célközönséghez.",
          404,
        ),
      );
    }

    const presentation = buildPresentation(documents, currentUser);
    //A prezentációt memóriába (bufferbe) generáljuk és közvetlenül
    //visszaküldjük - nem írjuk a public/ alá, így nem keletkezik se lemezen
    //felgyűlő fájl, se azonosítás nélkül letölthető nyilvános URL.
    const buffer = await presentation.write({ outputType: "nodebuffer" });

    response
      .status(200)
      .set({
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "Content-Disposition": 'attachment; filename="i-emer-export.pptx"',
        "X-Content-Type-Options": "nosniff",
      })
      .send(buffer);
  },
);

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export default createAudiencePresentation;

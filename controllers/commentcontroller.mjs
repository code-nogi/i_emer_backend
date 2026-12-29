/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import Commentdata from "../models/commentmodel.mjs";
import Informationdata from "../models/informationmodel.mjs";
import Recruitdata from "../models/recruitmodel.mjs";
import Votedata from "../models/votemodel.mjs";
import { catchAsync } from "../utilities/asynchelpers.mjs";
import AppError from "../utilities/apperror.mjs";
import {
  checkDocumentById,
  checkCanRead,
  checkCanUpdate,
  checkIsClosed,
  setAttachments,
  getDocumentById,
  filterBody,
  deleteUploadedFiles,
} from "../utilities/controllerhelpers.mjs";
import {
  COMMENT_CREATE_FIELDS as CREATE_FIELDS,
  COMMENT_UPDATE_FIELDS as UPDATE_FIELDS,
} from "../utilities/fieldwhitelists.mjs";

/*-------------------------------*/
/*HELPEREK                       */
/*-------------------------------*/
//A commentAnchorType (information/recruitment/vote) leképezése a megfelelő
//modellre, hogy a hozzászólás "eredeztető" bejegyzését le tudjuk kérdezni.
const ANCHOR_MODELS = {
  information: Informationdata,
  recruitment: Recruitdata,
  vote: Votedata,
};

//Az "eredeztető" bejegyzés (anchor) lekérdezése a típusa alapján. Érvénytelen
//típusnál 400, nem létező bejegyzésnél a getDocumentById dob 404-et.
const getAnchorDocument = async (anchorType, anchorId) => {
  const model = ANCHOR_MODELS[anchorType];
  if (!model) {
    throw new AppError(
      "Érvénytelen bejegyzéstípus (commentAnchorType) a hozzászóláshoz.",
      400,
    );
  }
  return getDocumentById(model, anchorId, "bejegyzés");
};

//Ha a hozzászólás egy másik hozzászólásra válasz (commentParent), ellenőrizzük,
//hogy a szülő létezik-e ÉS ugyanahhoz az anchorhoz (bejegyzéshez) tartozik-e -
//így nem lehet egy másik poszt kommentfája alá idegen választ befűzni.
const assertCommentParentMatchesAnchor = async (body) => {
  if (!body.commentParent) {
    return;
  }
  const parent = await Commentdata.findById(body.commentParent);
  if (!parent) {
    throw new AppError("A válaszolt hozzászólás nem található.", 404);
  }
  if (parent.commentAnchor !== body.commentAnchor) {
    throw new AppError(
      "A válaszolt hozzászólás nem ehhez a bejegyzéshez tartozik.",
      400,
    );
  }
};

//A komment fa felépítése
const buildCommentTree = (comments) => {
  const commentMapById = new Map();
  comments.forEach((comment) =>
    commentMapById.set(comment._id.toString(), { ...comment, children: [] }),
  );
  const document = [];
  commentMapById.forEach((comment) => {
    const parent =
      comment.commentParent &&
      commentMapById.get(comment.commentParent.toString());
    (parent ? parent.children : document).push(comment);
  });
  return document;
};

/*-------------------------------*/
/*ROUTE HANDLERS*/
/*-------------------------------*/
const getAllComment = catchAsync(async (request, response, next) => {
  //Database query
  const document = await Commentdata.find()
    .sort({ createdAt: -1 })
    .populate("commentAuthorDetails");
  //Response
  response.status(200).json({
    status: "success",
    results: document.length,
    data: { document },
  });
});

const getCommentById = catchAsync(async (request, response, next) => {
  //Database query
  const document = await Commentdata.findById(request.params.id).populate(
    "commentAuthorDetails",
  );
  //A nem létező Id kiszűrése
  checkDocumentById(document);
  //Response
  response.status(200).json({
    status: "success",
    data: { document },
  });
});

const getCommentTreeByAnchorId = catchAsync(async (request, response, next) => {
  //Database query anchor szerint szűrve, szűkített adattartalommal
  const comments = await Commentdata.find({
    commentAnchor: request.params.anchorid,
  })
    .sort({ createdAt: 1 })
    .populate(
      "commentAuthorDetails",
      "-username -role -position -createdAt -updatedAt -__v",
    )
    .lean();
  //A komment fa felépítése
  const document = buildCommentTree(comments);
  //Response
  response.status(200).json({
    status: "success",
    data: { document },
  });
});

const getCommentNumberByAnchorId = catchAsync(
  async (request, response, next) => {
    //Database query
    const document = await Commentdata.countDocuments({
      commentAnchor: request.params.anchorid,
    });
    //Response
    response.status(200).json({
      status: "success",
      data: { document },
    });
  },
);

const createNewComment = catchAsync(async (request, response, next) => {
  //Bejelentkezett felhasználó lekérdezése a jogosultságok kezeléséhez
  const currentUser = request.currentUser;
  //Ability szabályok létrehozása
  const ability = request.ability;
  //Body-ban nem megengedett adatok szűrése key whitelist alapján
  request.body = filterBody(request.body, CREATE_FIELDS);
  //Az eredeztető bejegyzés kinyerése
  const anchor = await getAnchorDocument(
    request.body.commentAnchorType,
    request.body.commentAnchor,
  );
  //Az eredeztető bejegyzés lezárásának ellenőrzése
  checkIsClosed(anchor.isClosed);
  //Az eredeztető bejegyzésre vonatkozó olvasási jogosultság ellenőrzése
  checkCanRead(ability, anchor);
  //A szülő komment meglétének és az azonos eredeztető bejegyzés ellenőrzése
  await assertCommentParentMatchesAnchor(request.body);
  //Szerző beállítása
  request.body.commentAuthor = currentUser.id;
  //Csatolmányok beállítása (létrehozáskor nincs törlendő régi fájl)
  setAttachments(request, null, "commentAttachments");
  //Database művelet
  const document = await Commentdata.create(request.body);
  //Response
  response.status(200).json({
    status: "success",
    data: { document },
  });
});

const updateComment = catchAsync(async (request, response, next) => {
  //Database query
  const comment = await getDocumentById(
    Commentdata,
    request.params.id,
    "hozzászólás",
  );
  //Az eredeztető bejegyzés kinyerése
  const anchor = await getAnchorDocument(
    comment.commentAnchorType,
    comment.commentAnchor,
  );
  //Az eredeztető bejegyzés lezárásának ellenőrzése
  checkIsClosed(anchor.isClosed);
  //A módosítási jogosultság ellenőrzése (a CASL "update"/"Comment" szabály a
  //komment szerzőjének enged).
  checkCanUpdate(
    request.ability,
    comment,
    "Comment",
    "Nincs jogosultságod a hozzászólás módosításához.",
  );
  //Body-ban nem megengedett adatok szűrése key whitelist alapján
  request.body = filterBody(request.body, UPDATE_FIELDS);
  //A törlendő régi fájlokat csak a sikeres DB-írás UTÁN távolítjuk el
  const removedAttachments = setAttachments(
    request,
    comment,
    "commentAttachments",
    "commentAttachmentsRemoved",
  );
  //Database művelet
  const document = await Commentdata.findByIdAndUpdate(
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
    data: { document },
  });
});

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export {
  getAllComment,
  getCommentById,
  getCommentTreeByAnchorId,
  getCommentNumberByAnchorId,
  createNewComment,
  updateComment,
};

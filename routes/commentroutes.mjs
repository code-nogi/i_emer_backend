/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import express from "express";
import { commentUpload } from "../utilities/upload.mjs";
import ntlmAuth from "../utilities/ntlm.mjs";
import { authenticate } from "../utilities/auth.mjs";
import {
  getAllComment,
  getCommentById,
  getCommentTreeByAnchorId,
  getCommentNumberByAnchorId,
  createNewComment,
  updateComment,
} from "../controllers/commentcontroller.mjs";

/*-------------------------------*/
/*GLOBAL VARIABLES*/
/*-------------------------------*/
const router = express.Router();

/*-------------------------------*/
/*SERVER ROUTING*/
/*-------------------------------*/
//A listázó/olvasó végpontok csak NTLM-azonosítást igényelnek (nem oldanak fel
//DB-usert), ezért sima ntlmAuth-ot kapnak - nem változik a viselkedésük.
router.route("/").get(ntlmAuth, getAllComment);
router.route("/:id").get(ntlmAuth, getCommentById);
router.route("/anchor/:anchorid").get(ntlmAuth, getCommentTreeByAnchorId);
router.route("/count/:anchorid").get(ntlmAuth, getCommentNumberByAnchorId);
//A létrehozás/módosítás a bejelentkezett usert igényli -> authenticate.
router
  .route("/")
  .post(
    authenticate,
    commentUpload.array("commentAttachments"),
    createNewComment,
  );
router
  .route("/:id")
  .patch(authenticate, commentUpload.array("commentAttachments"), updateComment);

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export default router;

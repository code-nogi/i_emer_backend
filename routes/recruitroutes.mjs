/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import express from "express";
import { recruitUpload } from "../utilities/upload.mjs";
import { authenticate } from "../utilities/auth.mjs";
import {
  getAllRecruit,
  getAllClosedRecruit,
  getRecruitById,
  createNewRecruit,
  updateReadRecruit,
  updateApplyRecruit,
  updateRecruit,
  closeRecruit,
  reopenRecruit,
} from "../controllers/recruitcontroller.mjs";

/*-------------------------------*/
/*GLOBAL VARIABLES*/
/*-------------------------------*/
const router = express.Router();

/*-------------------------------*/
/*SERVER ROUTING*/
/*-------------------------------*/
router.route("/").get(authenticate, getAllRecruit);
router.route("/closed").get(authenticate, getAllClosedRecruit);
router.route("/:id").get(authenticate, getRecruitById);
router
  .route("/")
  .post(authenticate, recruitUpload.array("attachments"), createNewRecruit);
router.route("/read/:id").patch(authenticate, updateReadRecruit);
router.route("/close/:id").patch(authenticate, closeRecruit);
router.route("/reopen/:id").patch(authenticate, reopenRecruit);
router.route("/apply/:id").patch(authenticate, updateApplyRecruit);
router
  .route("/:id")
  .patch(authenticate, recruitUpload.array("attachments"), updateRecruit);

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export default router;

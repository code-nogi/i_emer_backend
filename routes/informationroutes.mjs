/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import express from "express";
import { informationUpload } from "../utilities/upload.mjs";
import { authenticate } from "../utilities/auth.mjs";
import {
  getAllInformation,
  getAllClosedInformation,
  getInformationById,
  createNewInformation,
  updateReadInformation,
  updateInformation,
  closeInformation,
  reopenInformation,
} from "../controllers/informationcontroller.mjs";

/*-------------------------------*/
/*GLOBAL VARIABLES*/
/*-------------------------------*/
const router = express.Router();

/*-------------------------------*/
/*SERVER ROUTING*/
/*-------------------------------*/
router.route("/").get(authenticate, getAllInformation);
router.route("/closed").get(authenticate, getAllClosedInformation);
router.route("/:id").get(authenticate, getInformationById);
router
  .route("/")
  .post(
    authenticate,
    informationUpload.array("attachments"),
    createNewInformation,
  );
router.route("/read/:id").patch(authenticate, updateReadInformation);
router.route("/close/:id").patch(authenticate, closeInformation);
router.route("/reopen/:id").patch(authenticate, reopenInformation);
router
  .route("/:id")
  .patch(
    authenticate,
    informationUpload.array("attachments"),
    updateInformation,
  );

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export default router;

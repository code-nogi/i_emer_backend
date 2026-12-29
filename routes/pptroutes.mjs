/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import express from "express";
import { authenticate } from "../utilities/auth.mjs";
import createAudiencePresentation from "../controllers/pptcontroller.mjs";

/*-------------------------------*/
/*GLOBAL VARIABLES*/
/*-------------------------------*/
const router = express.Router();

/*-------------------------------*/
/*SERVER ROUTING*/
/*-------------------------------*/
router.route("/").post(authenticate, createAudiencePresentation);

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export default router;

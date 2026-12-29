/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import express from "express";
import ntlmAuth from "../utilities/ntlm.mjs";
import getConstant from "../controllers/constantcontroller.mjs";

/*-------------------------------*/
/*GLOBAL VARIABLES*/
/*-------------------------------*/
const router = express.Router();

/*-------------------------------*/
/*SERVER ROUTING*/
/*-------------------------------*/
router.route("/:constant").get(ntlmAuth, getConstant);

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export default router;

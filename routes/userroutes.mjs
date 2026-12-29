/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import express from "express";
import ntlmAuth from "../utilities/ntlm.mjs";
import { authenticate } from "../utilities/auth.mjs";
import {
  getAllUsers,
  getLoggedInUser,
  createNewUser,
  updateUser,
} from "../controllers/usercontroller.mjs";

/*-------------------------------*/
/*GLOBAL VARIABLES*/
/*-------------------------------*/
const router = express.Router();

/*-------------------------------*/
/*SERVER ROUTING*/
/*-------------------------------*/
//FONTOS: a "/me" a "/:username" ELŐTT legyen regisztrálva, különben a
//GET /me a paraméteres route-ra illeszkedne (username="me").
//A "/me" a bejelentkezett usert igényli -> authenticate; a listázó/kereső
//végpontok csak NTLM-azonosítást (nem oldanak fel DB-usert) -> sima ntlmAuth,
//így a viselkedésük nem változik.
router.route("/").get(ntlmAuth, getAllUsers);
router.route("/me").get(authenticate, getLoggedInUser);
router.route("/").post(authenticate, createNewUser);
router.route("/:id").patch(authenticate, updateUser);

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export default router;

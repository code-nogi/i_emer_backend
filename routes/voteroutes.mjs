/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import express from "express";
import { voteUpload } from "../utilities/upload.mjs";
import { authenticate } from "../utilities/auth.mjs";
import {
  getAllVote,
  getAllClosedVote,
  getVoteById,
  createNewVote,
  updateReadVote,
  updateVotingVote,
  updateVote,
  closeVote,
  reopenVote,
} from "../controllers/votecontroller.mjs";

/*-------------------------------*/
/*GLOBAL VARIABLES*/
/*-------------------------------*/
const router = express.Router();

/*-------------------------------*/
/*SERVER ROUTING*/
/*-------------------------------*/
router.route("/").get(authenticate, getAllVote);
router.route("/closed").get(authenticate, getAllClosedVote);
router.route("/:id").get(authenticate, getVoteById);
router
  .route("/")
  .post(authenticate, voteUpload.array("attachments"), createNewVote);
router.route("/read/:id").patch(authenticate, updateReadVote);
router.route("/close/:id").patch(authenticate, closeVote);
router.route("/reopen/:id").patch(authenticate, reopenVote);
router.route("/vote/:id").patch(authenticate, updateVotingVote);
router
  .route("/:id")
  .patch(authenticate, voteUpload.array("attachments"), updateVote);

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export default router;

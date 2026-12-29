/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import mongoose from "mongoose";
import validator from "validator";
import { INFORMATIONTYPES } from "../utilities/constants.mjs";

/*-------------------------------*/
/*DATABASE MODEL                 */
/*-------------------------------*/
const commentSchema = new mongoose.Schema(
  {
    commentAnchor: {
      type: String,
      validate: {
        validator: (value) => validator.isMongoId(value),
        message: (props) =>
          `A bejegyzés id (${props.value}) nem érvényes MongoDB id!`,
      },
      required: [true, "A hozzászólást eredeztető bejegyzést meg kell adni."],
    },
    commentAnchorType: {
      type: String,
      enum: INFORMATIONTYPES,
      required: [
        true,
        "A hozzászólást eredeztető bejegyzés típusát meg kell adni.",
      ],
    },
    commentParent: {
      type: String,
      validate: {
        validator: (value) => validator.isMongoId(value),
        message: (props) =>
          `A hozzászólás id (${props.value}) nem érvényes MongoDB id!`,
      },
    },
    commentAuthor: {
      type: String,
      validate: {
        validator: (value) => validator.isMongoId(value),
        message: (props) =>
          `A szerző id (${props.value}) nem érvényes MongoDB id!`,
      },
      required: [true, "A hozzászólás szerzőjét meg kell adni."],
    },
    commentText: {
      type: String,
      required: [true, "A hozzászólás szövegét meg kell adni."],
    },
    commentAttachments: {
      type: [String],
    },
    isCancelled: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "comments" },
);

//Virtual populate az author esetében
commentSchema.virtual("commentAuthorDetails", {
  ref: "Userdata",
  localField: "commentAuthor",
  foreignField: "_id",
  justOne: true,
});

commentSchema.set("toJSON", { virtuals: true });
commentSchema.set("toObject", { virtuals: true });

//Indexálás
commentSchema.index({ commentAnchor: 1, createdAt: 1 });

const Commentdata = mongoose.model("Commentdata", commentSchema);

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export default Commentdata;

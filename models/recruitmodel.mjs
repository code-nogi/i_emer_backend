/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import mongoose from "mongoose";
import validator from "validator";
import {
  authorFields,
  responsibleFields,
  audienceFields,
} from "./sharedfields.mjs";
import { INFORMATIONTYPES } from "../utilities/constants.mjs";
import { uniqueValueInArrayValidator } from "../utilities/modelhelpers.mjs";

/*-------------------------------*/
/*DATABASE MODEL                 */
/*-------------------------------*/
const recruitSchema = new mongoose.Schema(
  {
    isClosed: { type: Boolean, default: false },
    type: {
      type: String,
      enum: INFORMATIONTYPES,
      required: [true, "A bejegyzés típusát meg kell adni."],
    },
    title: {
      type: String,
      required: [true, "A bejegyzés címét meg kell adni."],
    },
    description: {
      type: String,
      required: [true, "A bejegyzés leírását meg kell adni."],
    },
    publicity: {
      type: Boolean,
      required: [true, "A jelentkezés nyilvánosságát meg kell adni."],
    },
    audienceGroup: String,
    //A Mongoose a Date mezőt castolja: érvénytelen bemenetre CastError -> 400.
    //Külön format-validáció felesleges volt (a validator.isDate a már castolt
    //Date-objektumon no-op, a format figyelmen kívül maradt).
    deadline: {
      type: Date,
    },
    appliedFor: {
      type: [
        {
          id: {
            type: String,
            validate: {
              validator: (value) => validator.isMongoId(value),
              message: (props) =>
                `A jelentkező id (${props.value}) nem érvényes MongoDB id!`,
            },
          },
          applyTime: {
            type: Date,
          },
        },
      ],
      validate: {
        validator: (array) => uniqueValueInArrayValidator(array, "id"),
        message: "Egy felhasználó csak egyszer jelentkezhet.",
      },
    },
    attachments: {
      type: [String],
    },
  },
  { timestamps: true, collection: "recruitments" },
);

//sharedfields.mjs-ben definiált mezők
recruitSchema.plugin(authorFields);
recruitSchema.plugin(responsibleFields);
recruitSchema.plugin(audienceFields);

//Virtual populate az appliedFor esetében
recruitSchema.virtual("appliedForDetails", {
  ref: "Userdata",
  localField: "appliedFor.id",
  foreignField: "_id",
});

recruitSchema.set("toJSON", { virtuals: true });
recruitSchema.set("toObject", { virtuals: true });

//Indexálás
recruitSchema.index({ createdAt: -1 });

const Recruitdata = mongoose.model("Recruitdata", recruitSchema);

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export default Recruitdata;

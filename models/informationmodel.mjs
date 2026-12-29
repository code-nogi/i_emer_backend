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
import {
  INFORMATIONTYPES,
  INFORMATIONTOPICS,
} from "../utilities/constants.mjs";
import { uniqueValueInArrayValidator } from "../utilities/modelhelpers.mjs";

/*-------------------------------*/
/*DATABASE MODEL                 */
/*-------------------------------*/
const informationSchema = new mongoose.Schema(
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
    topics: {
      type: [String],
      enum: Object.keys(INFORMATIONTOPICS),
      required: [true, "A bejegyzés témáját meg kell adni."],
      validate: {
        validator: (value) => Array.isArray(value) && value.length > 0,
        message: "A bejegyzés témáját meg kell adni.",
      },
    },
    description: {
      type: String,
      required: [true, "A bejegyzés leírását meg kell adni."],
    },
    cooperatives: {
      type: [
        {
          type: String,
          validate: {
            validator: (value) => validator.isMongoId(value),
            message: (props) =>
              `Az együttműködő id (${props.value}) nem érvényes MongoDB id!`,
          },
        },
      ],
      validate: {
        validator: (array) => uniqueValueInArrayValidator(array),
        message: "Egy felhasználó csak egyszer szerepelhet együttműködőként.",
      },
    },
    audienceGroup: String,
    attachments: {
      type: [String],
    },
  },
  { timestamps: true, collection: "informations" },
);

//sharedfields.mjs-ben definiált mezők
informationSchema.plugin(authorFields);
informationSchema.plugin(responsibleFields);
informationSchema.plugin(audienceFields);

//Virtual populate a cooperatives esetében
informationSchema.virtual("cooperativesDetails", {
  ref: "Userdata",
  localField: "cooperatives",
  foreignField: "_id",
});
//Virtual populate a comments esetében
informationSchema.virtual("commentDetails", {
  ref: "Commentdata",
  localField: "_id",
  foreignField: "commentAnchor",
});

informationSchema.set("toJSON", { virtuals: true });
informationSchema.set("toObject", { virtuals: true });

//Indexálás
informationSchema.index({ createdAt: -1 });

const Informationdata = mongoose.model("Informationdata", informationSchema);

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export default Informationdata;

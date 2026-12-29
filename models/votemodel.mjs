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
/*OPTION SUB-SCHEMA              */
/*-------------------------------*/
const optionSchema = new mongoose.Schema(
  {
    option: {
      type: String,
    },
    votes: {
      type: [
        {
          id: {
            type: String,
            validate: {
              validator: (value) => validator.isMongoId(value),
              message: (props) =>
                `A szavazó id (${props.value}) nem érvényes MongoDB id!`,
            },
          },
          voteTime: {
            type: Date,
          },
        },
      ],
    },
  },
  { _id: false },
);

optionSchema.virtual("voterDetails", {
  ref: "Userdata",
  localField: "votes.id",
  foreignField: "_id",
});
optionSchema.set("toJSON", { virtuals: true });
optionSchema.set("toObject", { virtuals: true });

/*-------------------------------*/
/*DATABASE MODEL                 */
/*-------------------------------*/
const voteSchema = new mongoose.Schema(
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
      required: [true, "A szavazás eredményének láthatóságát meg kell adni."],
    },
    isSecret: {
      type: Boolean,
      required: [true, "A szavazók láthatóságát meg kell adni."],
      validate: {
        validator: async function (value) {
          if (value === true) return true;
          let publicity;
          if (typeof this.getUpdate === "function") {
            const update = this.getUpdate();
            const updateSet = update.$set ?? update;
            if (Object.prototype.hasOwnProperty.call(updateSet, "publicity")) {
              publicity = updateSet.publicity;
            } else {
              const current = await this.model
                .findOne(this.getQuery())
                .select("publicity");
              publicity = current?.publicity;
            }
          } else {
            publicity = this.publicity;
          }
          return publicity === true;
        },
        message:
          "Ha a szavazás eredménye nem nyilvános, a szavazók listája sem lehet nyilvános.",
      },
    },
    audienceGroup: String,
    //A Mongoose Date-cast adja a 400-at érvénytelen dátumra; a format-validáció
    //no-op volt a már castolt Date-objektumon.
    deadline: {
      type: Date,
    },
    optionsAndVotes: {
      type: [optionSchema],
      validate: [
        {
          validator: (array) => uniqueValueInArrayValidator(array, "option"),
          message:
            "Már létezik ugyanilyen válaszlehetőség ennél a szavazásnál.",
        },
        {
          validator: (array) => {
            const allVoterIds = array.flatMap((option) =>
              option.votes.map((vote) => vote.id),
            );
            return uniqueValueInArrayValidator(allVoterIds);
          },
          message: "Egy felhasználó csak egyszer szavazhat.",
        },
      ],
    },
    attachments: {
      type: [String],
    },
  },
  { timestamps: true, collection: "votes" },
);

//sharedfields.mjs-ben definiált mezők
voteSchema.plugin(authorFields);
voteSchema.plugin(responsibleFields);
voteSchema.plugin(audienceFields);

voteSchema.set("toJSON", { virtuals: true });
voteSchema.set("toObject", { virtuals: true });

//Indexálás
voteSchema.index({ createdAt: -1 });

const Votedata = mongoose.model("Votedata", voteSchema);

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export default Votedata;

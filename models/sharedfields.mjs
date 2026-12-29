/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import validator from "validator";
import { uniqueValueInArrayValidator } from "../utilities/modelhelpers.mjs";

/*-------------------------------*/
/*SHARED DATABASE MODEL FIELDS   */
/*-------------------------------*/
const authorFields = (schema) => {
  schema.add({
    author: {
      type: String,
      validate: {
        validator: (value) => validator.isMongoId(value),
        message: (props) =>
          `A szerző id (${props.value}) nem érvényes MongoDB id!`,
      },
      required: [true, "A bejegyzés szerzőjét meg kell adni."],
    },
  });
  schema.virtual("authorDetails", {
    ref: "Userdata",
    localField: "author",
    foreignField: "_id",
    justOne: true,
  });
};

const responsibleFields = (schema) => {
  schema.add({
    responsible: {
      type: String,
      validate: {
        validator: (value) => validator.isMongoId(value),
        message: (props) =>
          `A felelős id (${props.value}) nem érvényes MongoDB id!`,
      },
      required: [true, "A bejegyzés felelősét meg kell adni."],
    },
  });
  schema.virtual("responsibleDetails", {
    ref: "Userdata",
    localField: "responsible",
    foreignField: "_id",
    justOne: true,
  });
};

const audienceFields = (schema) => {
  schema.add({
    audience: {
      type: [
        {
          id: {
            type: String,
            validate: {
              validator: (value) => validator.isMongoId(value),
              message: (props) =>
                `A célközönség id (${props.value}) nem érvényes MongoDB id!`,
            },
            required: [true, "A bejegyzés célközönségét meg kell adni."],
          },
          checkTime: {
            type: Date,
          },
        },
      ],
      required: [true, "A bejegyzés célközönségét meg kell adni."],
      validate: [
        {
          validator: (array) => Array.isArray(array) && array.length > 0,
          message: "A bejegyzés célközönségét meg kell adni.",
        },
        {
          validator: (array) => uniqueValueInArrayValidator(array, "id"),
          message: "Egy felhasználó csak egyszer szerepelhet a célközönségben.",
        },
      ],
    },
  });
  schema.virtual("audienceDetails", {
    ref: "Userdata",
    localField: "audience.id",
    foreignField: "_id",
  });

  //Létrehozáskor a szerző automatikusan bekerül az audience-be, hogy megismerte
  schema.pre("validate", function () {
    if (!this.isNew || !this.author) {
      return;
    }
    const alreadyIncluded = this.audience.some(
      (entry) => entry.id === this.author,
    );
    if (!alreadyIncluded) {
      this.audience.push({ id: this.author, checkTime: new Date() });
    } else {
      this.audience.find((audience) => audience.id === this.author).checkTime =
        new Date();
    }
  });
};

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export { authorFields, responsibleFields, audienceFields };

/* TODOs:
1. USER elérhetőségek (email, telefon)
*/

/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import mongoose from "mongoose";
import validator from "validator";
import { USER_RANKS, USER_ROLES } from "../utilities/constants.mjs";

/*-------------------------------*/
/*CONSTANTS                      */
/*-------------------------------*/
//Csak magyar betű, és az első karakter nagybetű (a többi kis- vagy nagybetű).
const HUNGARIAN_NAME_REGEX = /^[A-ZÁÉÍÓÖŐÚÜŰ][a-zA-ZáéíóöőúüűÁÉÍÓÖŐÚÜŰ ]*$/;

/*-------------------------------*/
/*DATABASE MODEL                 */
/*-------------------------------*/
const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, "A felhasználó azonosítóját meg kell adni."],
      validate: {
        validator: (value) => /^[a-z]{2}[a-z0-9]{6}$/.test(value),
        message: (props) =>
          `A felhasználó azonosítója (${props.value}) nem megfelelő formátumú!`,
      },
    },
    role: {
      type: String,
      enum: Object.keys(USER_ROLES),
      required: [true, "A felhasználó beosztását meg kell adni."],
    },
    rank: {
      type: String,
      enum: Object.keys(USER_RANKS),
      required: [true, "A felhasználó rendfokozatát meg kell adni."],
    },
    position: {
      type: String,
    },
    firstname: {
      type: String,
      required: [true, "A felhasználó keresztnevét meg kell adni."],
      validate: {
        validator: (value) => HUNGARIAN_NAME_REGEX.test(value),
        message: (props) =>
          `A keresztnév (${props.value}) csak magyar betűt tartalmazhat, és nagybetűvel kell kezdődnie.`,
      },
    },
    middlename: {
      type: String,
      validate: {
        validator: (value) => {
          if (value === "") return true;
          return HUNGARIAN_NAME_REGEX.test(value);
        },
        message: (props) =>
          `A középső név (${props.value}) csak magyar betűt tartalmazhat, és nagybetűvel kell kezdődnie.`,
      },
    },
    lastname: {
      type: String,
      required: [true, "A felhasználó vezetéknevét meg kell adni."],
      validate: {
        validator: (value) => HUNGARIAN_NAME_REGEX.test(value),
        message: (props) =>
          `A vezetéknév (${props.value}) csak magyar betűt tartalmazhat, és nagybetűvel kell kezdődnie.`,
      },
    },
    iconKey: {
      type: String,
    },
    iconColor: {
      type: String,
      validate: {
        validator: (value) => validator.isHexColor(value),
        message: (props) =>
          `Az iconColor (${props.value}) nem érvényes hexadecimális színkód!`,
      },
    },
  },
  { timestamps: true, collection: "users" },
);

//POSITION beállítása (document.save()/create() esetén)
userSchema.pre("save", function () {
  if (this.isModified("role")) {
    this.position = USER_ROLES[this.role];
  }
});

//POSITION beállítása (findByIdAndUpdate/findOneAndUpdate esetén) - ezeknél
//nincs document-instance ("this" itt a Query), így a role-t az update
//objektumból ($set alatt vagy közvetlenül) kell kiolvasni.
userSchema.pre("findOneAndUpdate", function () {
  const update = this.getUpdate();
  const role = update.$set?.role ?? update.role;
  if (!role) {
    return;
  }
  if (update.$set) {
    update.$set.position = USER_ROLES[role];
  } else {
    update.position = USER_ROLES[role];
  }
});

//Virtual populate
userSchema.set("toJSON", { virtuals: true });
userSchema.set("toObject", { virtuals: true });

//Indexálás
userSchema.index({ username: 1 }, { unique: true });

const Userdata = mongoose.model("Userdata", userSchema);

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export default Userdata;

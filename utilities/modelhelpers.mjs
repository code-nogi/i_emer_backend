/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
//import serverLog from "./serverlog.mjs";

/*-------------------------------*/
/*MODEL VALIDATORS*/
/*-------------------------------*/
const uniqueValueInArrayValidator = (array, key) => {
  let uniqueValues;
  if (key) {
    uniqueValues = array.map((element) => element[key]);
  } else {
    uniqueValues = array;
  }
  return uniqueValues.length === new Set(uniqueValues).size;
};

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export { uniqueValueInArrayValidator };

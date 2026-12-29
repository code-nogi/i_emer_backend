/*-------------------------------*/
/*MODUL IMPORT                   */
/*-------------------------------*/
import { catchAsync } from "../utilities/asynchelpers.mjs";
import AppError from "../utilities/apperror.mjs";
import {
  INFORMATIONTOPICS,
  USER_RANKS,
  USER_ROLES,
  USER_GROUPS,
} from "../utilities/constants.mjs";

/*-------------------------------*/
/*CREATE CONSTANT OBJECT         */
/*-------------------------------*/
const constantObject = {
  topics: INFORMATIONTOPICS,
  userranks: USER_RANKS,
  userroles: USER_ROLES,
  usergroups: USER_GROUPS,
};

/*-------------------------------*/
/*ROUTE HANDLERS                 */
/*-------------------------------*/
const getConstant = catchAsync(async (request, response, next) => {
  const document = constantObject[request.params.constant];
  if (!document) return next(new AppError("Ismeretlen konstans.", 404));
  response.status(200).json({
    status: "success",
    data: { document },
  });
});

/*-------------------------------*/
/*MODUL EXPORT                   */
/*-------------------------------*/
export default getConstant;

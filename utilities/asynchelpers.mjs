/*-------------------------------*/
/*MODUL IMPORT*/
/*-------------------------------*/
import { serverLog } from "./serverlog.mjs";

/*-------------------------------*/
/*RETRY TASKS*/
/*-------------------------------*/
const withRetry = async (asyncFunction, options = {}) => {
  const {
    subject = "",
    retries = 3, // Hány alkalommal próbálkozzon
    retryDelay = 1000, // Kezdő késleltetés ms-ben
    backoffFactor = 2, // Exponenciális szorzó
    shouldRetry = () => true, // Eldönti, hogy adott hibánál érdemes-e retryolni
  } = options;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await asyncFunction();
    } catch (error) {
      const canRetry = shouldRetry(error);

      serverLog(
        "warn",
        `⚠️ ${attempt}/${retries} ${subject} kísérlet. Hiba: ${
          error.message || error
        }`,
      );

      if (attempt === retries || !canRetry) {
        serverLog(
          "error",
          `❌ ${subject} meghiúsult ${attempt} kísérlet után az alábbi hiba miatt: ${
            error.message || error
          }`,
        );
        throw error;
      }

      const delay = retryDelay * Math.pow(backoffFactor, attempt - 1);
      await new Promise((res) => setTimeout(res, delay));
    }
  }
};

/*-------------------------------*/
/*CATCH ASYNC ERRORS*/
/*-------------------------------*/
const catchAsync = (asyncFunction) => {
  return (request, response, next) => {
    asyncFunction(request, response, next).catch((error) => next(error));
  };
};

/*-------------------------------*/
/*MODUL EXPORT*/
/*-------------------------------*/
export { withRetry, catchAsync };

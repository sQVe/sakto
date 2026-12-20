import { Cause, Result } from 'effect';

export const diagnostic = (cause: Cause.Cause<Error>): string => {
  const error = Cause.findError(cause);

  if (Result.isSuccess(error) && !Cause.hasDies(cause)) {
    return error.success.message;
  }

  return Cause.pretty(cause);
};

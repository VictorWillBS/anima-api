import { AppException } from './app.exception';

export class RlsViolationException extends AppException {
  readonly code = 'NOT_FOUND';
  readonly httpStatus = 404;
}

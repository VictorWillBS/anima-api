import { AppException } from './app.exception';

export class ValidationException extends AppException {
  readonly code = 'VALIDATION_ERROR';
  readonly httpStatus = 400;
}

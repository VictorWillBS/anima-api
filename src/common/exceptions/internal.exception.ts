import { AppException } from './app.exception';

export class InternalException extends AppException {
  readonly code = 'INTERNAL_ERROR';
  readonly httpStatus = 500;
}

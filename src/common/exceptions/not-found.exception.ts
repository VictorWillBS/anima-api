import { AppException } from './app.exception';

export class NotFoundException extends AppException {
  readonly code = 'NOT_FOUND';
  readonly httpStatus = 404;
}

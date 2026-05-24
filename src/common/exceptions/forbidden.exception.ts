import { AppException } from './app.exception';

export class ForbiddenException extends AppException {
  readonly code: string;
  readonly httpStatus = 403;

  constructor(message: string, code = 'FORBIDDEN', cause?: unknown) {
    super(message, cause);
    this.code = code;
  }
}

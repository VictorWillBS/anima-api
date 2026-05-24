import { PipeTransform, ArgumentMetadata } from '@nestjs/common';
import { ZodSchema, ZodError } from 'zod';
import { ValidationException } from '../exceptions/validation.exception';

export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema?: ZodSchema) {}

  transform(value: unknown, _metadata: ArgumentMetadata): unknown {
    if (!this.schema) {
      return value;
    }
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new ValidationException(
        this.formatZodError(result.error),
        result.error,
      );
    }
    return result.data;
  }

  private formatZodError(error: ZodError): string {
    return error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ');
  }
}

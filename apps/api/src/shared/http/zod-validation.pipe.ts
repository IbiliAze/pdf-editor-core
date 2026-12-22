////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Injectable, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Parses one argument with a schema from `@pdf-editor/contracts`: `@Body(zodPipe(ROUTES.signIn.body))`. A failure throws the
 * `ZodError`, which the exception filter answers as a 400 with `invalid`. A request with no body is one with an empty
 * body, so that its refusal names what is missing.
 */
@Injectable()
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.infer<T>> {
  /** Public so a test can check it is the schema the route table declares. */
  constructor(readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    return this.schema.parse(value ?? {});
  }
}

export const zodPipe = <T extends z.ZodType>(schema: T): ZodValidationPipe<T> => new ZodValidationPipe(schema);
